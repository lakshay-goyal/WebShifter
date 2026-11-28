// Load the shared WhatsApp runtime contract (agents/contracts/whatsapp). The agent validator,
// exporter and simulator use it so authored packages match what both plugins execute.
import { existsSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { resolve } from 'node:path';
const kit = fileURLToPath(new URL('../', import.meta.url));
export function contractsDirectory() {
  const candidates = [process.env.AGENCY_CONTRACTS_DIR, resolve(kit, '../../contracts')].filter(Boolean);
  const found = candidates.find(dir => existsSync(resolve(dir, 'whatsapp/runtime-profile.v2.json')));
  if (!found) throw new Error('Shared contracts not found: expected agents/contracts/whatsapp or AGENCY_CONTRACTS_DIR');
  return found;
}
let cached;
export function runtimeProfile() {
  cached ??= JSON.parse(readFileSync(resolve(contractsDirectory(), 'whatsapp/runtime-profile.v2.json'), 'utf8'));
  return cached;
}
export function conversationVectors() {
  return JSON.parse(readFileSync(resolve(contractsDirectory(), 'whatsapp/conversation-vectors.json'), 'utf8'));
}
