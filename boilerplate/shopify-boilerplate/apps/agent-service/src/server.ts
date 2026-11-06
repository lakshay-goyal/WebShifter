import {createServer} from 'node:http';
import {commerceToolPolicy} from '@agency/ai';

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

server.listen(4100, '127.0.0.1', () =>
  console.log('Local service: http://127.0.0.1:4100/health'),
);
