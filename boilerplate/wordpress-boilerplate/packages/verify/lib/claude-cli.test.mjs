// Claude CLI judge backend (no network, no login: a fake `claude` stands in):
//   node --test packages/verify/lib/claude-cli.test.mjs
// SYNC: identical in shopify-boilerplate and wordpress-boilerplate.
import assert from 'node:assert/strict';
import { chmodSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { claudeCliArgs, claudeCliEnv, claudeCliMessage, parseClaudeCliOutput, runClaudeCliJudge } from './claude-cli.mjs';

const schema = { type: 'object', required: ['scores'], properties: { scores: { type: 'object' } } };
const lines = (...messages) => messages.map((m) => JSON.stringify(m)).join('\n') + '\n';
const success = (extra = {}) => ({ type: 'result', subtype: 'success', is_error: false, stop_reason: 'end_turn', structured_output: { scores: { typography: 3 } }, usage: { input_tokens: 2, cache_creation_input_tokens: 1000, cache_read_input_tokens: 10, output_tokens: 40 }, modelUsage: { 'claude-opus-5-5': {} }, ...extra });

test('runs isolated: no tools, MCP, skills, settings or saved session; judge system prompt; schema enforced', () => {
  const args = claudeCliArgs({ model: 'claude-opus-5-5', schema, effort: 'high' });
  const value = (flag) => args[args.indexOf(flag) + 1];
  assert.equal(args[0], '-p');
  assert.equal(value('--tools'), '');
  assert.equal(value('--setting-sources'), '');
  assert.equal(value('--model'), 'claude-opus-5-5');
  assert.equal(value('--effort'), 'high');
  assert.equal(value('--input-format'), 'stream-json');
  assert.deepEqual(JSON.parse(value('--json-schema')), schema);
  assert.match(value('--system-prompt'), /independent visual judge/);
  for (const flag of ['--strict-mcp-config', '--disable-slash-commands', '--no-session-persistence']) assert.ok(args.includes(flag), flag);
  assert.ok(!args.includes('--bare'), '--bare would force API-key auth');
  assert.ok(!claudeCliArgs({ model: 'm', schema }).includes('--effort'));
});

test('sends the Messages API content blocks unchanged as one stream-json user line', () => {
  const content = [{ type: 'text', text: 'BUILD | home' }, { type: 'image', source: { type: 'base64', media_type: 'image/png', data: 'AAAA' } }];
  const line = claudeCliMessage(content);
  assert.ok(line.endsWith('\n') && line.indexOf('\n') === line.length - 1);
  assert.deepEqual(JSON.parse(line), { type: 'user', message: { role: 'user', content } });
});

test('strips ANTHROPIC_API_KEY so the CLI login is used', () => {
  const env = claudeCliEnv({ ANTHROPIC_API_KEY: 'sk-test', PATH: '/bin' });
  assert.equal(env.ANTHROPIC_API_KEY, undefined); assert.equal(env.PATH, '/bin');
});

test('reads the structured answer, served model and total input tokens', () => {
  const out = parseClaudeCliOutput(lines({ type: 'system', subtype: 'init' }, { type: 'assistant', message: { model: 'claude-opus-5-5', content: [] } }, success()));
  assert.deepEqual(out, { parsed: { scores: { typography: 3 } }, served_model: 'claude-opus-5-5', usage: { input_tokens: 1012, output_tokens: 40 } });
  assert.equal(parseClaudeCliOutput(lines(success())).served_model, 'claude-opus-5-5', 'falls back to modelUsage');
});

test('fails loudly on errors, refusals, missing output and logged-out CLIs', () => {
  assert.throws(() => parseClaudeCliOutput(''), /without a result/);
  assert.throws(() => parseClaudeCliOutput(lines(success({ stop_reason: 'refusal' }))), /refused/);
  assert.throws(() => parseClaudeCliOutput(lines(success({ structured_output: undefined, result: 'not json' }))), /no structured output/);
  assert.throws(() => parseClaudeCliOutput(lines({ type: 'result', subtype: 'success', is_error: true, result: 'Not logged in · Please run /login' })), /log in, or use --backend api/);
  assert.throws(() => parseClaudeCliOutput(lines({ type: 'result', subtype: 'error_max_turns', is_error: false })), /error_max_turns/);
});

function fakeClaude(t, body) {
  const dir = mkdtempSync(path.join(os.tmpdir(), 'fake-claude-')); t.after(() => rmSync(dir, { recursive: true, force: true }));
  const bin = path.join(dir, 'claude'); const record = path.join(dir, 'record.json');
  writeFileSync(bin, `#!/usr/bin/env node\nconst fs=require('fs');let input='';process.stdin.on('data',d=>input+=d).on('end',()=>{\nfs.writeFileSync(${JSON.stringify(record)},JSON.stringify({args:process.argv.slice(2),cwd:process.cwd(),key:process.env.ANTHROPIC_API_KEY??null,input}));\n${body}\n});\n`);
  chmodSync(bin, 0o755);
  return { bin, read: () => JSON.parse(readFileSync(record, 'utf8')) };
}

test('runs one fake claude -p end to end in an empty temporary directory', async (t) => {
  const saved = process.env.ANTHROPIC_API_KEY; process.env.ANTHROPIC_API_KEY = 'sk-should-not-leak';
  t.after(() => { if (saved === undefined) delete process.env.ANTHROPIC_API_KEY; else process.env.ANTHROPIC_API_KEY = saved; });
  const reply = lines({ type: 'assistant', message: { model: 'claude-opus-5-5', content: [] } }, success());
  const fake = fakeClaude(t, `process.stdout.write(${JSON.stringify(reply)});`);
  const content = [{ type: 'text', text: 'hello' }];
  const out = await runClaudeCliJudge({ content, schema, model: 'claude-opus-5-5', effort: 'high', bin: fake.bin });
  assert.deepEqual(out.parsed, { scores: { typography: 3 } });
  const seen = fake.read();
  assert.equal(seen.key, null);
  assert.deepEqual(JSON.parse(seen.input).message.content, content);
  assert.ok(path.basename(seen.cwd).startsWith('agency-judge-'), seen.cwd);
  assert.ok(!seen.cwd.startsWith(process.cwd()), 'must not run inside the repository');
});

test('reports a missing CLI, a failing CLI and a timeout', async (t) => {
  await assert.rejects(runClaudeCliJudge({ content: [], schema, model: 'm', bin: '/nonexistent/claude' }), /Claude CLI not found/);
  const failing = fakeClaude(t, `process.stderr.write('boom\\n');process.exit(3);`);
  await assert.rejects(runClaudeCliJudge({ content: [], schema, model: 'm', bin: failing.bin }), /without a result.*exit 3[\s\S]*boom/);
  const slow = fakeClaude(t, `setTimeout(()=>{},60000);`);
  await assert.rejects(runClaudeCliJudge({ content: [], schema, model: 'm', bin: slow.bin, timeoutMs: 300 }), /timed out/);
});
