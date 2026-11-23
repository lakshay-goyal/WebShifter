import {createServer} from 'node:http';
import {commerceToolPolicy} from '@agency/ai';

const port = Number(process.env.AGENT_SERVICE_PORT ?? 4100);
if (!Number.isInteger(port) || port < 1 || port > 65535) throw new Error('AGENT_SERVICE_PORT must be an integer from 1 to 65535');

const server = createServer((request, response) => {
  if (request.method !== 'GET' || request.url !== '/health') {
    response.writeHead(404).end();
    return;
  }
  response.writeHead(200, {'Content-Type': 'application/json'});
  response.end(
    JSON.stringify({
      status: 'ok',
      assistantConfigured: false,
      policy: commerceToolPolicy,
    }),
  );
});

server.listen(port, '127.0.0.1', () =>
  console.log(`Local service: http://127.0.0.1:${port}/health`),
);
