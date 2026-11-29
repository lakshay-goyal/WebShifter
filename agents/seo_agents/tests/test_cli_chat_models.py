"""claude_cli / codex_cli providers with a canned process runner: argv, timeout -> TransportError, is_error -> error,
auth failures -> AuthError, structured_output preferred, codex -o file parsing."""

import json
from pathlib import Path
import unittest
from unittest.mock import patch

from langchain_core.messages import AIMessage, HumanMessage, SystemMessage

from seo_agents.external_service_clients.llm_providers import cli_chat_models
from seo_agents.external_service_clients.llm_providers.cli_chat_models import (
    ClaudeCliChatModel, CliRun, CodexCliChatModel, messages_to_prompt)
from seo_agents.external_service_clients.openrouter_llm.model_call_retry import AuthError, ModelCallError, TransportError
from seo_agents.external_service_clients.openrouter_llm.prompt_cache_and_json_schema import with_json_schema

SCHEMA = {'type': 'object', 'required': ['title']}
MESSAGES = [SystemMessage(content='You write titles.'), HumanMessage(content='{"page": "/rings"}')]


class CannedRunner:
    def __init__(self, run, write_out=None):
        self.run, self.write_out, self.calls = run, write_out, []

    def __call__(self, command, cwd, timeout, env, input_text=None):
        self.calls.append({'command': command, 'cwd': cwd, 'timeout': timeout, 'env': env, 'stdin': input_text})
        if 'system-prompt-file' in ' '.join(command):
            path = command[command.index('--system-prompt-file') + 1]
            self.calls[-1]['system'] = Path(path).read_text()
        if self.write_out is not None:
            Path(command[command.index('-o') + 1]).write_text(self.write_out)
        return self.run


def claude_stdout(**fields):
    return json.dumps({'type': 'result', 'subtype': 'success', 'is_error': False, 'result': 'text answer',
                       'usage': {'input_tokens': 10, 'output_tokens': 5, 'cache_read_input_tokens': 3}, **fields})


class ClaudeCliTests(unittest.TestCase):
    def test_argv_and_structured_output_is_preferred(self):
        runner = CannedRunner(CliRun(0, claude_stdout(structured_output={'title': 'Rings'})))
        model = ClaudeCliChatModel(model_name='sonnet', runner=runner, timeout=42)
        with patch.dict('os.environ', {'ANTHROPIC_API_KEY': 'k', 'GITHUB_TOKEN': 'secret', 'PATH': '/bin'}, clear=True):
            reply = with_json_schema(model, SCHEMA, 'x').invoke(MESSAGES)
        call = runner.calls[0]
        command = call['command']
        self.assertEqual(command[:5], ['claude', '-p', '## Input\n{"page": "/rings"}', '--output-format', 'json'])
        for flag in ('--model', '--system-prompt-file', '--tools', '--strict-mcp-config', '--max-turns',
                     '--no-session-persistence', '--json-schema'):
            self.assertIn(flag, command)
        self.assertEqual(command[command.index('--model') + 1], 'sonnet')
        self.assertEqual(command[command.index('--tools') + 1], '')
        self.assertEqual(json.loads(command[command.index('--json-schema') + 1]), SCHEMA)
        self.assertEqual(call['system'], 'You write titles.')
        self.assertEqual(call['timeout'], 42)
        self.assertEqual(call['env'], {'PATH': '/bin', 'ANTHROPIC_API_KEY': 'k'})
        self.assertFalse(Path(call['cwd']).exists())  # a fresh temp dir, removed afterwards
        self.assertEqual(json.loads(reply.content), {'title': 'Rings'})
        self.assertEqual(reply.usage_metadata['input_tokens'], 13)
        self.assertEqual(reply.usage_metadata['output_tokens'], 5)

    def test_result_text_without_schema(self):
        runner = CannedRunner(CliRun(0, claude_stdout()))
        reply = ClaudeCliChatModel(runner=runner).invoke(MESSAGES)
        self.assertEqual(reply.content, 'text answer')
        self.assertNotIn('--json-schema', runner.calls[0]['command'])
        self.assertNotIn('--model', runner.calls[0]['command'])

    def test_timeout_maps_to_transport_error(self):
        with self.assertRaisesRegex(TransportError, 'cli timeout'):
            ClaudeCliChatModel(runner=CannedRunner(CliRun(None, timed_out=True))).invoke(MESSAGES)

    def test_is_error_raises(self):
        runner = CannedRunner(CliRun(0, claude_stdout(is_error=True, subtype='error_max_turns')))
        with self.assertRaises(ModelCallError) as raised:
            ClaudeCliChatModel(runner=runner).invoke(MESSAGES)
        self.assertNotIsInstance(raised.exception, AuthError)

    def test_login_failure_is_an_auth_error(self):
        runner = CannedRunner(CliRun(1, '', 'Invalid API key. Please run /login'))
        with self.assertRaises(AuthError):
            ClaudeCliChatModel(runner=runner).invoke(MESSAGES)

    def test_default_runner_is_run_cli_process(self):
        runner = CannedRunner(CliRun(0, claude_stdout()))
        with patch.object(cli_chat_models, 'run_cli_process', runner):
            ClaudeCliChatModel().invoke(MESSAGES)
        self.assertEqual(len(runner.calls), 1)


class CodexCliTests(unittest.TestCase):
    def test_argv_stdin_and_output_file(self):
        runner = CannedRunner(CliRun(0, 'log noise'), write_out='Here you go: {"title": "Rings"}')
        reply = with_json_schema(CodexCliChatModel(model_name='gpt-x', runner=runner), SCHEMA, 'x').invoke(MESSAGES)
        command = runner.calls[0]['command']
        self.assertEqual(command[:6], ['codex', 'exec', '-', '--sandbox', 'read-only', '--skip-git-repo-check'])
        self.assertEqual(command[command.index('-m') + 1], 'gpt-x')
        self.assertIn('--output-schema', command)
        self.assertTrue(runner.calls[0]['stdin'].startswith('You write titles.\n\n## Input\n'))
        self.assertEqual(json.loads(reply.content), {'title': 'Rings'})

    def test_timeout_and_failure(self):
        with self.assertRaises(TransportError):
            CodexCliChatModel(runner=CannedRunner(CliRun(None, timed_out=True))).invoke(MESSAGES)
        with self.assertRaises(AuthError):
            CodexCliChatModel(runner=CannedRunner(CliRun(1, '', 'Not logged in: run codex login'))).invoke(MESSAGES)


class PromptTests(unittest.TestCase):
    def test_messages_to_prompt_carries_repair_turns(self):
        turns = [['human', '{"a": 1}'], ['ai', '{"title": "x"}'], ['human', 'title too short']]
        self.assertEqual(messages_to_prompt(turns), '## Input\n{"a": 1}\n\n## Previous answer\n{"title": "x"}\n\n'
                                                    '## Validator feedback\ntitle too short')
        runner = CannedRunner(CliRun(0, claude_stdout()))
        ClaudeCliChatModel(runner=runner).invoke(MESSAGES + [AIMessage(content='{}'), HumanMessage(content='fix it')])
        self.assertIn('## Validator feedback\nfix it', runner.calls[0]['command'][2])


class RunCliProcessTests(unittest.TestCase):
    def test_timeout_kills_the_process_group_and_stdout_is_captured(self):
        import os
        import tempfile
        env = {'PATH': os.environ.get('PATH', '/bin:/usr/bin')}
        with tempfile.TemporaryDirectory() as cwd:
            self.assertTrue(cli_chat_models.run_cli_process(['sleep', '5'], cwd, 0.3, env).timed_out)
            run = cli_chat_models.run_cli_process(['cat'], cwd, 5, env, input_text='hello')
        self.assertEqual((run.returncode, run.stdout, run.timed_out), (0, 'hello', False))


if __name__ == '__main__':
    unittest.main()
