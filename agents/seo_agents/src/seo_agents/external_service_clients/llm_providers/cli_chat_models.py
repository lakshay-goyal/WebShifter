"""ClaudeCliChatModel / CodexCliChatModel: one `claude -p` or `codex exec` subprocess per model call.

For unattended runs (cron, CI). Inside a host agent prefer the harness provider: a nested CLI session costs a full
context load per call. Each call runs in a fresh temp dir (no CLAUDE.md, no project settings), in its own process
group (killed on timeout, SEO_LLM_CLI_TIMEOUT), with an env of PATH, HOME and the CLI's own auth variables, at most
SEO_LLM_CLI_CONCURRENCY at a time. Timeout -> TransportError('cli timeout') (backed off); a failed exit that mentions
login/auth -> AuthError (trips the gap-worker latch).
"""

from __future__ import annotations

from dataclasses import dataclass
import json
import os
from pathlib import Path
import subprocess
import tempfile
import threading
from typing import Any, ClassVar

from langchain_core.language_models.chat_models import BaseChatModel
from langchain_core.messages import AIMessage
from langchain_core.outputs import ChatGeneration, ChatResult

from seo_agents.external_service_clients.llm_providers.harness_chat_model import bound_schema, split_system
from seo_agents.external_service_clients.openrouter_llm.model_call_retry import AuthError, ModelCallError, TransportError
from seo_agents.external_service_clients.openrouter_llm.model_reply_json_parsing import parse_json_object
from seo_agents.shared.errors.error_reporting import describe_error
from seo_agents.utils.config import setting_int, setting_text

CLAUDE_AUTH_VARIABLES = ('ANTHROPIC_API_KEY', 'ANTHROPIC_AUTH_TOKEN', 'CLAUDE_CODE_OAUTH_TOKEN', 'ANTHROPIC_BASE_URL',
                         'CLAUDE_CONFIG_DIR', 'CLAUDE_CODE_USE_BEDROCK', 'CLAUDE_CODE_USE_VERTEX')
CODEX_AUTH_VARIABLES = ('OPENAI_API_KEY', 'OPENAI_BASE_URL', 'CODEX_HOME')
AUTH_FAILURE_WORDS = ('login', 'log in', 'auth', 'unauthorized', 'api key', 'credential')
STDERR_TAIL = 600


def messages_to_prompt(turns):
    """[[role, text], ...] after the system prompt -> one prompt: the input, then each previous answer and the
    validator feedback on it."""
    parts = []
    for index, (role, text) in enumerate(turns or []):
        if index == 0 and role == 'human':
            parts.append('## Input\n' + text)
        elif role == 'ai':
            parts.append('## Previous answer\n' + text)
        elif role == 'human':
            parts.append('## Validator feedback\n' + text)
        else:
            parts.append('## ' + str(role).title() + '\n' + text)
    return '\n\n'.join(parts)


@dataclass
class CliRun:
    returncode: int | None
    stdout: str = ''
    stderr: str = ''
    timed_out: bool = False


def stop_process_group(process):
    """Signal the CLI's whole session (it may spawn helpers), then reap it."""
    import signal
    for sig, wait in ((signal.SIGTERM, 10), (signal.SIGKILL, 5)):
        try:
            os.killpg(process.pid, sig)
        except (ProcessLookupError, PermissionError, AttributeError):
            process.kill()
        try:
            process.wait(timeout=wait)
            return
        except subprocess.TimeoutExpired:
            continue


def run_cli_process(command, cwd, timeout, env, input_text=None):
    """Run one CLI call in its own process group; the whole group is killed on timeout."""
    try:
        process = subprocess.Popen(command, cwd=cwd, stdin=subprocess.PIPE if input_text is not None else subprocess.DEVNULL,
                                   stdout=subprocess.PIPE, stderr=subprocess.PIPE, text=True, env=env,
                                   start_new_session=True)
    except OSError as error:
        return CliRun(returncode=127, stderr=command[0] + ': could not start: ' + describe_error(error, 200))
    try:
        stdout, stderr = process.communicate(input=input_text, timeout=timeout)
    except subprocess.TimeoutExpired:
        stop_process_group(process)
        try:
            process.communicate(timeout=5)
        except (subprocess.TimeoutExpired, ValueError, OSError):
            pass
        return CliRun(returncode=None, timed_out=True)
    return CliRun(returncode=process.returncode, stdout=stdout or '', stderr=stderr or '')


_SEMAPHORE_LOCK = threading.Lock()
_SEMAPHORE = None


def cli_semaphore():
    global _SEMAPHORE
    with _SEMAPHORE_LOCK:
        if _SEMAPHORE is None:
            try:
                size = setting_int('SEO_LLM_CLI_CONCURRENCY', empty_means_default=True) or 2
            except ValueError:
                size = 2
            _SEMAPHORE = threading.BoundedSemaphore(max(1, size))
        return _SEMAPHORE


def cli_timeout():
    try:
        return setting_int('SEO_LLM_CLI_TIMEOUT', empty_means_default=True) or 600
    except ValueError:
        return 600


def cli_model_aliases(setting):
    """SEO_CLAUDE_CLI_MODELS / SEO_CODEX_CLI_MODELS as {tier: alias} ({} when unset or not JSON)."""
    text = setting_text(setting, empty_means_default=True)
    if not text:
        return {}
    try:
        value = json.loads(text)
    except ValueError:
        return {}
    return value if isinstance(value, dict) else {}


CLI_MODEL_ALIASES = {'claude_cli': 'SEO_CLAUDE_CLI_MODELS', 'codex_cli': 'SEO_CODEX_CLI_MODELS'}


def cli_model_for_tier(provider, tier):
    """The CLI's model alias for a tier (None: the CLI's configured model)."""
    aliases = cli_model_aliases(CLI_MODEL_ALIASES[provider])
    return aliases.get(tier) or aliases.get('default')


def cli_env(auth_variables, environment=None):
    environment = os.environ if environment is None else environment
    names = ('PATH', 'HOME') + tuple(auth_variables)
    return {name: environment[name] for name in names if environment.get(name)}


def failure_error(cli, run):
    text = ((run.stderr or '') + '\n' + (run.stdout or ''))[-STDERR_TAIL:]
    if any(word in text.lower() for word in AUTH_FAILURE_WORDS):
        return AuthError(cli + ' cli auth failure: ' + text.strip())
    return ModelCallError(cli + ' cli exit ' + str(run.returncode) + ': ' + text.strip())


class CliChatModel(BaseChatModel):
    """Shared body: build the prompt, cap concurrency, map timeouts and failures."""

    model_name: str | None = None
    agent: str = 'unknown'
    tier_hint: str = 'default'
    temperature: float = 0
    max_tokens: int | None = None
    timeout: int | None = None
    supports_sampled_votes: bool = True
    runner: Any = None  # tests: a stand-in for run_cli_process

    cli: ClassVar[str] = 'cli'

    def _run(self, command, cwd, env, input_text=None):
        runner = self.runner or run_cli_process
        with cli_semaphore():
            run = runner(command, cwd, self.timeout or cli_timeout(), env, input_text=input_text)
        if run.timed_out:
            raise TransportError('cli timeout')
        return run

    def _generate(self, messages, stop=None, run_manager=None, **kwargs):
        system, turns = split_system(messages)
        schema = bound_schema(kwargs)
        with tempfile.TemporaryDirectory(prefix='seo-' + self.cli + '-') as work:
            content, usage, metadata = self.call(Path(work), system, messages_to_prompt(turns), schema)
        message = AIMessage(content=content, usage_metadata=usage,
                            response_metadata={'provider': self.cli + '_cli', 'model_name': self.model_name,
                                               'finish_reason': 'stop', **metadata})
        return ChatResult(generations=[ChatGeneration(message=message)])

    def call(self, work, system, prompt, schema):
        raise NotImplementedError


def zero_usage():
    return {'input_tokens': 0, 'output_tokens': 0, 'total_tokens': 0}


class ClaudeCliChatModel(CliChatModel):
    cli: ClassVar[str] = 'claude'

    @property
    def _llm_type(self):
        return 'claude-cli'

    def command(self, prompt, system_file, schema):
        command = ['claude', '-p', prompt, '--output-format', 'json']
        if self.model_name:
            command += ['--model', self.model_name]
        command += ['--system-prompt-file', str(system_file), '--tools', '', '--strict-mcp-config', '--max-turns', '2',
                    '--no-session-persistence']
        if schema:
            command += ['--json-schema', json.dumps(schema, ensure_ascii=False)]
        return command

    def call(self, work, system, prompt, schema):
        system_file = work / 'system-prompt.md'
        system_file.write_text(system, encoding='utf-8')
        run = self._run(self.command(prompt, system_file, schema), str(work), cli_env(CLAUDE_AUTH_VARIABLES))
        try:
            data = json.loads(run.stdout)
        except ValueError:
            data = None
        if not isinstance(data, dict):
            raise failure_error(self.cli, run)
        if data.get('is_error') or data.get('subtype', 'success') != 'success':
            if run.returncode:
                error = failure_error(self.cli, run)
                if isinstance(error, AuthError):
                    raise error
            raise ModelCallError('claude cli error (' + str(data.get('subtype')) + '): ' + str(data.get('result'))[:STDERR_TAIL])
        if data.get('structured_output') is not None:
            output = data['structured_output']
            content = output if isinstance(output, str) else json.dumps(output, ensure_ascii=False)
        else:
            content = str(data.get('result') or '')
        return content, claude_usage(data.get('usage')), {'total_cost_usd': data.get('total_cost_usd')}


def claude_usage(usage):
    if not isinstance(usage, dict):
        return zero_usage()
    cache_read = int(usage.get('cache_read_input_tokens') or 0)
    cache_write = int(usage.get('cache_creation_input_tokens') or 0)
    input_tokens = int(usage.get('input_tokens') or 0) + cache_read + cache_write
    output_tokens = int(usage.get('output_tokens') or 0)
    return {'input_tokens': input_tokens, 'output_tokens': output_tokens, 'total_tokens': input_tokens + output_tokens,
            'input_token_details': {'cache_read': cache_read, 'cache_creation': cache_write}}


class CodexCliChatModel(CliChatModel):
    cli: ClassVar[str] = 'codex'

    @property
    def _llm_type(self):
        return 'codex-cli'

    def command(self, schema_file, out_file):
        command = ['codex', 'exec', '-', '--sandbox', 'read-only', '--skip-git-repo-check']
        if self.model_name:
            command += ['-m', self.model_name]
        if schema_file is not None:
            command += ['--output-schema', str(schema_file)]
        return command + ['-o', str(out_file)]

    def call(self, work, system, prompt, schema):
        schema_file = None
        if schema:
            schema_file = work / 'output-schema.json'
            schema_file.write_text(json.dumps(schema), encoding='utf-8')
        out_file = work / 'last-message.txt'
        stdin = (system + '\n\n' if system else '') + prompt
        run = self._run(self.command(schema_file, out_file), str(work), cli_env(CODEX_AUTH_VARIABLES), input_text=stdin)
        if run.returncode:
            raise failure_error(self.cli, run)
        try:
            content = out_file.read_text(encoding='utf-8')
        except OSError:
            raise ModelCallError('codex cli wrote no last message') from None
        if schema:
            content = json.dumps(parse_json_object(content), ensure_ascii=False)
        return content, zero_usage(), {}
