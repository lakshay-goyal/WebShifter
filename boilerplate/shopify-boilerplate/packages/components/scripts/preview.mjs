/** Isolated UI preview: uses the workspace's Vite/Tailwind, no store credentials. */
import { fileURLToPath } from 'node:url';
import { createServer } from '../../../apps/storefront/node_modules/vite/dist/node/index.js';
import tailwind from '../../../apps/storefront/node_modules/@tailwindcss/vite/dist/index.mjs';
const server = await createServer({
  configFile: false,
  root: fileURLToPath(new URL('../preview', import.meta.url)),
  plugins: [tailwind()],
  server: { host: '127.0.0.1', port: 4176, strictPort: true },
});
await server.listen();
server.printUrls();
