/**
 * Starter agent packages the client can import as drafts. Two sources, both server-side folders only:
 *  - starter: `<client>/agent-packages/{email,whatsapp}/*.bundle.json` (written by create-client.sh)
 *  - sample:  vendored contract fixtures `contracts/agency/{email,whatsapp}/fixtures/*.bundle.json`
 * The browser only ever sees and sends opaque ids; a client-supplied path is never read.
 */
import { createHash } from "node:crypto";
import { existsSync, lstatSync, readdirSync, readFileSync } from "node:fs";
import { join, resolve, sep } from "node:path";

export type AgentPackageKind = "email" | "whatsapp";
export type AgentPackageSource = "starter" | "sample";
export type StarterPackageMeta = { tenant?: string; package_revision?: string; generated_at?: string };
export type StarterPackageEntry = {
  id: string;
  kind: AgentPackageKind;
  source: AgentPackageSource;
  file: string;
  size: number;
  meta: StarterPackageMeta;
};
export type StarterPackageDirectories = { starterDir?: string | null; samplesDir?: string | null };

export const AGENT_PACKAGE_SIZE_LIMITS: Record<AgentPackageKind, number> = {
  email: 5 * 1024 * 1024,
  whatsapp: 2 * 1024 * 1024,
};
const KINDS: AgentPackageKind[] = ["email", "whatsapp"];

function firstExistingDirectory(candidates: string[]) {
  for (const candidate of candidates) {
    try {
      if (existsSync(candidate) && lstatSync(candidate).isDirectory()) return candidate;
    } catch {
      /* unreadable candidate */
    }
  }
  return null;
}

export function resolveStarterPackageDirectories(
  overrides: StarterPackageDirectories = {},
): { starterDir: string | null; samplesDir: string | null } {
  const cwd = process.cwd();
  const starterDir =
    overrides.starterDir !== undefined
      ? overrides.starterDir
      : process.env.AGENCY_AGENT_PACKAGES_DIR
        ? resolve(process.env.AGENCY_AGENT_PACKAGES_DIR)
        : firstExistingDirectory([join(cwd, "agent-packages"), resolve(cwd, "../../agent-packages")]);
  const samplesDir =
    overrides.samplesDir !== undefined
      ? overrides.samplesDir
      : process.env.AGENCY_CONTRACTS_DIR
        ? resolve(process.env.AGENCY_CONTRACTS_DIR)
        : firstExistingDirectory([join(cwd, "contracts/agency"), resolve(cwd, "../../contracts/agency")]);
  return { starterDir, samplesDir };
}

const packageId = (kind: string, source: string, file: string) =>
  createHash("sha256").update(`${kind}\0${source}\0${file}`).digest("hex").slice(0, 24);

function readMeta(json: unknown): StarterPackageMeta {
  const meta =
    json && typeof json === "object" && !Array.isArray(json)
      ? (json as { meta?: Record<string, unknown> }).meta
      : undefined;
  const out: StarterPackageMeta = {};
  if (meta && typeof meta === "object") {
    for (const key of ["tenant", "package_revision", "generated_at"] as const)
      if (typeof meta[key] === "string") out[key] = (meta[key] as string).slice(0, 200);
  }
  return out;
}

type Located = StarterPackageEntry & { absolutePath: string };

function scanFolder(folder: string, kind: AgentPackageKind, source: AgentPackageSource, root: string): Located[] {
  let names: string[];
  try {
    if (!lstatSync(folder).isDirectory()) return [];
    names = readdirSync(folder).filter((n) => n.endsWith(".bundle.json")).sort();
  } catch {
    return [];
  }
  const found: Located[] = [];
  for (const name of names) {
    const absolutePath = join(folder, name);
    try {
      const stat = lstatSync(absolutePath);
      if (stat.isSymbolicLink() || !stat.isFile()) continue;
      if (stat.size > AGENT_PACKAGE_SIZE_LIMITS[kind]) continue;
      const json = JSON.parse(readFileSync(absolutePath, "utf8"));
      const file = absolutePath.slice(root.length + 1).split(sep).join("/");
      found.push({
        id: packageId(kind, source, file),
        kind,
        source,
        file,
        size: stat.size,
        meta: readMeta(json),
        absolutePath,
      });
    } catch {
      /* unparseable or unreadable: skip */
    }
  }
  return found;
}

function locateStarterPackages(overrides: StarterPackageDirectories = {}): Located[] {
  const { starterDir, samplesDir } = resolveStarterPackageDirectories(overrides);
  const out: Located[] = [];
  for (const kind of KINDS) {
    if (starterDir) out.push(...scanFolder(join(starterDir, kind), kind, "starter", starterDir));
    if (samplesDir) out.push(...scanFolder(join(samplesDir, kind, "fixtures"), kind, "sample", samplesDir));
  }
  return out;
}

export function listStarterAgentPackages(overrides: StarterPackageDirectories = {}): StarterPackageEntry[] {
  return locateStarterPackages(overrides).map(({ absolutePath: _absolutePath, ...entry }) => entry);
}

/** Read a discovered package by its opaque id. Unknown ids are refused. */
export function readStarterAgentPackage(
  id: string,
  overrides: StarterPackageDirectories = {},
): { entry: StarterPackageEntry; bundle: unknown } {
  const located = /^[a-f0-9]{24}$/.test(id) ? locateStarterPackages(overrides).find((p) => p.id === id) : undefined;
  if (!located) throw new Error("That starter package is no longer available. Reload the page.");
  const { absolutePath, ...entry } = located;
  // Re-check at read time: the file must still be a regular, in-cap file directly in its folder.
  const stat = lstatSync(absolutePath);
  if (stat.isSymbolicLink() || !stat.isFile() || stat.size > AGENT_PACKAGE_SIZE_LIMITS[entry.kind])
    throw new Error("That starter package is no longer available. Reload the page.");
  return { entry, bundle: JSON.parse(readFileSync(absolutePath, "utf8")) };
}
