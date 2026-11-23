#!/usr/bin/env node
// Local-only identity and port allocation. No credentials are stored here.
import {existsSync, readFileSync, writeFileSync} from 'node:fs';
import {createServer} from 'node:net';
import {spawnSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import {join, resolve} from 'node:path';

const root = fileURLToPath(new URL('../', import.meta.url));
export async function runtimeEnvironment(base = root, allocate = false) {
  const file = join(base, 'config/runtime.json');
  if (!existsSync(file)) return {};
  const config = JSON.parse(readFileSync(file, 'utf8'));
  if (!/^[a-z0-9][a-z0-9-]{0,62}$/.test(config.project || '')) throw new Error('Invalid local runtime project identity.');
  for (const key of ['httpPort', 'mailPort', 'smtpPort']) {
    if (!Number.isInteger(config[key]) || config[key] < 0 || config[key] > 65535) throw new Error(`Invalid runtime ${key}.`);
  }
  const env = {...process.env, COMPOSE_PROJECT_NAME: config.project};
  if (allocate) {
    const running = spawnSync('docker', ['compose', 'ps', '--status', 'running', '-q'], {cwd: base, env, encoding: 'utf8'});
    // Existing project bindings already own their ports. Never probe another
    // client's ports by stopping containers or changing its stored identity.
    if (!running.stdout?.trim()) {
      const sockets = [];
      try {
        for (const key of ['httpPort', 'mailPort', 'smtpPort']) {
          const server = createServer();
          await new Promise((accept, reject) => {
            server.once('error', reject);
            server.listen(config[key], '127.0.0.1', accept);
          });
          sockets.push(server);
          config[key] = server.address().port;
        }
      } catch (error) {
        throw new Error(`Client port is occupied. Stop this client's runtime or set its unused port to 0 in config/runtime.json, then retry. ${error.code || ''}`);
      } finally { await Promise.all(sockets.map(server => new Promise(done => server.close(done)))); }
    }
    writeFileSync(file, JSON.stringify(config, null, 2) + '\n');
  }
  const result = {
    COMPOSE_PROJECT_NAME: config.project,
    AGENCY_HTTP_PORT: String(config.httpPort), AGENCY_MAIL_PORT: String(config.mailPort), AGENCY_SMTP_PORT: String(config.smtpPort),
    WP_HOME: `http://127.0.0.1:${config.httpPort}`,
  };
  if (allocate) {
    const envFile = join(base, '.env');
    const existing = existsSync(envFile) ? readFileSync(envFile, 'utf8') : '';
    // Only replace our marked block. User credentials, comments and other
    // settings outside it remain byte-for-byte intact.
    const preserved = existing.replace(/^# BEGIN AGENCY LOCAL RUNTIME\n[\s\S]*?^# END AGENCY LOCAL RUNTIME\n?/gm, '');
    const block = '# BEGIN AGENCY LOCAL RUNTIME\n' + Object.entries(result).map(([key, value]) => `${key}=${value}`).join('\n') + '\n# END AGENCY LOCAL RUNTIME\n';
    writeFileSync(envFile, preserved + (preserved && !preserved.endsWith('\n') ? '\n' : '') + block);
  }
  return result;
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {
    const env = await runtimeEnvironment(root, process.argv.includes('--allocate'));
    console.log(process.argv.includes('--shell') ? Object.entries(env).map(([key, value]) => `export ${key}='${value}'`).join('\n') : JSON.stringify(env, null, 2));
  } catch (error) { console.error(error.message); process.exitCode = 1; }
}
