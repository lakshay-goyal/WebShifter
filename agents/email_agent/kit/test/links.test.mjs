// links check (rules K-03 and I-06) against a local HTTP server: no request ever leaves the machine.
import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import http from 'node:http';
import crypto from 'node:crypto';
import { spawn } from 'node:child_process';
import { makeFullStore, KIT } from './helpers.mjs';
import { globStore } from '../lib/paths.mjs';

const REPORT = 'reports/validation-report.json';
const stores = [];
after(() => stores.forEach((s) => s.cleanup()));

/** Async CLI run, so the in-process server keeps answering. */
function cliAsync(s, ...args) {
  return new Promise((resolve) => {
    const child = spawn(process.execPath, [path.join(KIT, 'cli.mjs'), ...args], { env: s.env, cwd: path.dirname(KIT) });
    let stdout = '', stderr = '';
    child.stdout.on('data', (d) => { stdout += d; });
    child.stderr.on('data', (d) => { stderr += d; });
    child.on('close', (code) => resolve({ code, stdout, stderr }));
  });
}

function snapshot(root) {
  const out = {};
  const walk = (dir) => {
    for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
      const abs = path.join(dir, e.name);
      if (e.isDirectory()) walk(abs);
      else out[path.relative(root, abs).split(path.sep).join('/')] = crypto.createHash('sha256').update(fs.readFileSync(abs)).digest('hex');
    }
  };
  walk(root);
  return out;
}
const changed = (a, b) => [...new Set([...Object.keys(a), ...Object.keys(b)])].filter((k) => a[k] !== b[k]).sort();

/** Point every static URL of the built templates at `base`; optionally append extra markup to the first template. */
function rewriteTemplates(s, base, extra = '') {
  const files = globStore(s.root, 'templates/*/*/email.html').sort();
  files.forEach((rel, i) => {
    let html = s.read(rel).replaceAll('https://example-store.test', base);
    if (i === 0 && extra) html = html.replace('</body>', `${extra}</body>`);
    s.write(rel, html);
  });
  return files;
}

async function startServer() {
  const requests = [];
  const gif = Buffer.alloc(600 * 1024, 1);
  const png = Buffer.alloc(2048, 2);
  const server = http.createServer((req, res) => {
    requests.push(`${req.method} ${req.url}`);
    const send = (status, type, body) => {
      res.writeHead(status, { 'content-type': type, 'content-length': body.length });
      res.end(req.method === 'HEAD' ? undefined : body);
    };
    if (req.url === '/missing') return send(404, 'text/plain', Buffer.from('not found'));
    if (req.url === '/cdn/logo.png') return send(200, 'image/png', png);
    if (req.url === '/big.gif') return send(200, 'image/gif', gif);
    return send(200, 'text/html', Buffer.from('<p>ok</p>'));
  });
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  return { server, requests, base: `http://127.0.0.1:${server.address().port}` };
}

test('links check records K-03 and I-06 findings and changes only the two report files', async () => {
  const s = makeFullStore(); stores.push(s);
  const { server, requests, base } = await startServer();
  try {
    const files = rewriteTemplates(s, base, `<a href="${base}/missing">gone</a><img src="${base}/big.gif" alt="" width="100"><a href="mailto:x@example.com">m</a>`);
    s.cli('audit', '--store', s.store);
    const before = s.readJson(REPORT);
    assert.ok(before.findings.some((f) => f.check === 'AUD-04' && f.location === 'links'));
    const snap = snapshot(s.root);

    const r = await cliAsync(s, 'links', 'check', '--store', s.store);
    assert.equal(r.code, 0, r.stdout + r.stderr);
    assert.deepEqual(changed(snap, snapshot(s.root)), ['reports/validation-report.json', 'reports/validation-report.md']);
    assert.deepEqual([...new Set(requests.map((x) => x.split(' ')[1]))].sort(), ['/big.gif', '/cdn/logo.png', '/missing', '/policies/refund-policy']);

    const report = s.readJson(REPORT);
    const by = (check) => report.findings.filter((f) => f.check === check);
    assert.deepEqual(by('K-03').map((f) => [f.artifact, f.location, f.severity]), [[files[0], `${base}/missing`, 'warning']]);
    const i06 = by('I-06');
    assert.ok(i06.some((f) => f.artifact === files[0] && f.location === `${base}/big.gif` && f.severity === 'warning' && /500 KB/.test(f.message)));
    for (const rel of files) assert.ok(i06.some((f) => f.artifact === rel && f.location === 'total' && f.severity === 'info'), rel);
    assert.match(i06.find((f) => f.artifact === files[1] && f.location === 'total').message, /2048 bytes/);
    for (const name of ['links', 'images']) assert.equal(report.checks.find((c) => c.check === name).status, 'run');
    assert.ok(!report.findings.some((f) => f.check === 'AUD-04' && ['links', 'images'].includes(f.location)));
    assert.equal(report.summary.warning, report.findings.filter((f) => f.severity === 'warning').length);

    // A re-run of the audit keeps the results while the compiled templates are unchanged …
    s.cli('audit', '--store', s.store);
    const again = s.readJson(REPORT);
    assert.deepEqual(again.findings.filter((f) => ['K-03', 'I-06'].includes(f.check)).map((f) => f.id).sort(), [...by('K-03'), ...i06].map((f) => f.id).sort());
    assert.equal(again.checks.find((c) => c.check === 'links').status, 'run');
    // … and drops them once a template changes.
    s.write(files[1], s.read(files[1]).replace('</body>', '<!-- changed --></body>'));
    s.cli('audit', '--store', s.store);
    const third = s.readJson(REPORT);
    assert.equal(third.checks.find((c) => c.check === 'links').status, 'skipped');
    assert.ok(!third.findings.some((f) => f.check === 'K-03'));
  } finally {
    server.close();
  }
});

test('links check refuses a stale report and exits 2 without network, leaving the report unchanged', async () => {
  const s = makeFullStore(); stores.push(s);
  const probe = http.createServer();
  await new Promise((r) => probe.listen(0, '127.0.0.1', r));
  const closed = `http://127.0.0.1:${probe.address().port}`;
  await new Promise((r) => probe.close(r));

  assert.equal((await cliAsync(s, 'links', 'check', '--store', s.store)).code, 1, 'no report yet');
  rewriteTemplates(s, closed);
  s.cli('audit', '--store', s.store);
  const snap = snapshot(s.root);
  const r = await cliAsync(s, 'links', 'check', '--store', s.store);
  assert.equal(r.code, 2, r.stdout + r.stderr);
  assert.match(r.stdout + r.stderr, /network/);
  assert.deepEqual(changed(snap, snapshot(s.root)), []);

  const html = globStore(s.root, 'templates/*/*/email.html')[0];
  s.write(html, s.read(html) + '\n');
  assert.equal((await cliAsync(s, 'links', 'check', '--store', s.store)).code, 1, 'stale report');
});

test('with no static URL the checks run with nothing to check', async () => {
  const s = makeFullStore(); stores.push(s);
  for (const rel of globStore(s.root, 'templates/*/*/email.html')) {
    s.write(rel, s.read(rel).replace(/https:\/\/example-store\.test[^"']*/g, '{{ shop.url | url }}'));
  }
  s.cli('audit', '--store', s.store);
  const r = await cliAsync(s, 'links', 'check', '--store', s.store);
  assert.equal(r.code, 0, r.stdout + r.stderr);
  assert.match(r.stdout, /nothing to check/);
  const report = s.readJson(REPORT);
  for (const name of ['links', 'images']) assert.equal(report.checks.find((c) => c.check === name).status, 'run');
  assert.ok(!report.findings.some((f) => ['K-03', 'I-06'].includes(f.check)));
});
