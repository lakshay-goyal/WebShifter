/**
 * Test preload (bunfig.toml). `bun test ./tests` runs every file in one process with one module registry, so
 * apps/admin/app/db.server is evaluated once and caches a single PrismaClient on globalThis.prismaGlobal. Each
 * test file points DATABASE_URL at its own temporary SQLite file before importing db.server; without this
 * preload, later files silently share the first file's database (often already deleted by its afterAll).
 *
 * The accessor below hands db.server a proxy that resolves the real client from the *current* DATABASE_URL on
 * every property access, creating one PrismaClient per URL. Behaviour of a single file run is unchanged.
 */
// The PrismaClient class comes from the first client db.server creates (no @prisma/client import here:
// it resolves only from apps/admin).
type PrismaClient = any;

const clients = new Map<string, PrismaClient>();
let created = false;
let PrismaClientClass: (new (options?: unknown) => PrismaClient) | null = null;

function clientForCurrentUrl(): PrismaClient {
  const url = process.env.DATABASE_URL ?? "";
  let client = clients.get(url);
  if (!client) {
    client = new PrismaClientClass!(url ? { datasourceUrl: url } : undefined);
    clients.set(url, client);
  }
  return client;
}

const proxy: PrismaClient = new Proxy({}, {
  get(_target, property) {
    const client = clientForCurrentUrl();
    const value = Reflect.get(client, property, client);
    return typeof value === "function" ? value.bind(client) : value;
  },
  has(_target, property) {
    return Reflect.has(clientForCurrentUrl(), property);
  },
});

Object.defineProperty(globalThis, "prismaGlobal", {
  configurable: true,
  get() {
    return created ? proxy : undefined;
  },
  set(value: PrismaClient) {
    if (!value) {
      created = false;
      return;
    }
    // db.server constructs a client for the URL current at first import; adopt it for that URL.
    const url = process.env.DATABASE_URL ?? "";
    if (value !== proxy) {
      PrismaClientClass ??= (value as { constructor: new (options?: unknown) => PrismaClient }).constructor;
      if (!clients.has(url)) clients.set(url, value);
    }
    created = true;
  },
});

process.once("beforeExit", () => {
  for (const client of clients.values()) void client.$disconnect().catch(() => {});
});
