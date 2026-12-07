// Visual-judge backend that runs one judge request through the locally logged-in Claude Code CLI
// (`claude -p`) instead of the Anthropic SDK, so no ANTHROPIC_API_KEY is needed.
//
// Each call is a new, stateless `claude -p` process:
// - it runs in an empty temporary directory, so no project CLAUDE.md, AGENTS.md or repository is in reach;
// - no built-in tools, MCP servers, skills or setting files, and no saved session;
// - a judge-only system prompt replaces Claude Code's default system prompt;
// - the exact Messages API content blocks (text + base64 images) go in as one stream-json user message;
// - --json-schema enforces the answer shape, read back from the result's `structured_output`.
// ANTHROPIC_API_KEY is removed from the child's environment, so the CLI's own login is used.
//
//   node --test packages/verify/lib/claude-cli.test.mjs
// SYNC: identical in shopify-boilerplate and wordpress-boilerplate.
import { spawn } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';

export const CLAUDE_CLI_SYSTEM_PROMPT = 'You are an independent visual judge. You have no tools and no files. Judge only from the images and text in the user message, and give your answer through the structured output.';
const TIMEOUT_MS = 20 * 60 * 1000;

/** Command-line arguments for one isolated judge run. */
export function claudeCliArgs({ model, schema, effort }) {
  const args = [
    '-p', '--input-format', 'stream-json', '--output-format', 'stream-json', '--verbose',
    '--model', model, '--tools', '', '--strict-mcp-config', '--disable-slash-commands',
    '--no-session-persistence', '--setting-sources', '',
    '--system-prompt', CLAUDE_CLI_SYSTEM_PROMPT, '--json-schema', JSON.stringify(schema),
  ];
  if (effort) args.push('--effort', effort);
  return args;
}

/** The single stream-json input line: the same content blocks the Messages API request carries. */
export function claudeCliMessage(content) {
  return JSON.stringify({ type: 'user', message: { role: 'user', content } }) + '\n';
}

/** Environment for the child: the parent's, minus the API key, so the CLI login is used. */
export function claudeCliEnv(env = process.env) {
  const out = { ...env }; delete out.ANTHROPIC_API_KEY; return out;
}

/** Reads the stream-json output: the structured answer, the model that served it and token usage. */
export function parseClaudeCliOutput(stdout) {
  let result = null; let servedModel = null;
  for (const line of stdout.split('\n')) {
    if (!line.trim()) continue;
    let message; try { message = JSON.parse(line); } catch { continue; }
    if (message.type === 'assistant' && message.message?.model) servedModel = message.message.model;
    if (message.type === 'result') result = message;
  }
  if (!result) throw new Error('Claude CLI ended without a result message');
  if (result.is_error || result.subtype !== 'success') {
    const detail = [result.subtype, result.api_error_status && `status ${result.api_error_status}`, typeof result.result === 'string' && result.result].filter(Boolean).join(': ');
    throw new Error('Claude CLI judge run failed: ' + (detail || 'unknown error') + loginHint(detail));
  }
  if (result.stop_reason === 'refusal') throw new Error('judge request was refused');
  const parsed = result.structured_output ?? (typeof result.result === 'string' ? safeJson(result.result) : null);
  if (!parsed || typeof parsed !== 'object') throw new Error('Claude CLI returned no structured output');
  const usage = result.usage || {};
  const inputTokens = ['input_tokens', 'cache_creation_input_tokens', 'cache_read_input_tokens'].reduce((sum, k) => sum + (Number(usage[k]) || 0), 0);
  servedModel = servedModel || Object.keys(result.modelUsage || {})[0] || null;
  return { parsed, served_model: servedModel, usage: { input_tokens: inputTokens, output_tokens: Number(usage.output_tokens) || 0 } };
}

function safeJson(text) { try { return JSON.parse(text); } catch { return null; } }
function loginHint(detail) {
  return /log ?in|auth|credential|401/i.test(detail) ? ' (run `claude` once and log in, or use --backend api with ANTHROPIC_API_KEY)' : '';
}

/** One judge run through `claude -p`. Resolves to { parsed, served_model, usage }. */
export function runClaudeCliJudge({ content, schema, model, effort, bin = process.env.AGENCY_CLAUDE_BIN || 'claude', timeoutMs = TIMEOUT_MS }) {
  const cwd = mkdtempSync(path.join(os.tmpdir(), 'agency-judge-'));
  return new Promise((resolve, reject) => {
    const child = spawn(bin, claudeCliArgs({ model, schema, effort }), { cwd, env: claudeCliEnv(), stdio: ['pipe', 'pipe', 'pipe'] });
    let stdout = ''; let stderr = ''; let timedOut = false;
    const timer = setTimeout(() => { timedOut = true; child.kill('SIGTERM'); }, timeoutMs);
    child.stdout.setEncoding('utf8').on('data', (d) => { stdout += d; });
    child.stderr.setEncoding('utf8').on('data', (d) => { stderr += d; });
    child.stdin.on('error', () => {}); // a child that exits early closes stdin; the exit path reports it
    child.on('error', (error) => {
      clearTimeout(timer);
      reject(error.code === 'ENOENT' ? new Error(`Claude CLI not found (${bin}); install Claude Code and log in, or use --backend api with ANTHROPIC_API_KEY`) : error);
    });
    child.on('close', (code) => {
      clearTimeout(timer); rmSync(cwd, { recursive: true, force: true });
      if (timedOut) return reject(new Error(`Claude CLI judge run timed out after ${Math.round(timeoutMs / 60000)} min`));
      try { resolve(parseClaudeCliOutput(stdout)); } catch (error) {
        const tail = stderr.trim().split('\n').slice(-5).join('\n');
        reject(new Error(error.message + (code ? ` (exit ${code})` : '') + (tail ? '\n' + tail : '')));
      }
    });
    child.stdin.end(claudeCliMessage(content));
  });
}
