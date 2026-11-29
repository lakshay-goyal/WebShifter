#!/usr/bin/env node
// Convert the `convert_asset` changes of an seo changes.json to WebP/AVIF (spec C2, run by seo-fix in the client).
//
//   node convert_images.mjs <changes.json> [--root <client checkout>] [--quality 80] [--ids chg_a,chg_b] [--dry-run]
//
// changes.json is the flat list of v2 records (or {changes: [...]}). For every record with op "convert_asset" it
// writes asset.dest (default: <name>.webp next to asset.src) at the given quality, never deletes or overwrites the
// original, skips a dest that already exists, and prints the byte savings. It uses `sharp` when it can be imported
// and falls back to `bunx sharp-cli` otherwise. Exit code 1 when any conversion failed.

import { spawnSync } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, statSync } from "node:fs";
import path from "node:path";

function parseArgs(argv) {
  const args = { file: null, root: process.cwd(), quality: 80, ids: null, dryRun: false };
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === "--root") args.root = path.resolve(argv[++i]);
    else if (arg === "--quality") args.quality = Number(argv[++i]);
    else if (arg === "--ids") args.ids = new Set(argv[++i].split(",").filter(Boolean));
    else if (arg === "--dry-run") args.dryRun = true;
    else if (!args.file) args.file = arg;
  }
  if (!args.file) {
    console.error("usage: convert_images.mjs <changes.json> [--root dir] [--quality 80] [--ids a,b] [--dry-run]");
    process.exit(2);
  }
  if (!Number.isFinite(args.quality) || args.quality < 1 || args.quality > 100) args.quality = 80;
  return args;
}

function conversions(file, ids) {
  const data = JSON.parse(readFileSync(file, "utf8"));
  const records = Array.isArray(data) ? data : data.changes || [];
  return records
    .filter((r) => r && r.op === "convert_asset" && r.asset && r.asset.src)
    .filter((r) => !ids || ids.has(r.id))
    .map((r) => {
      const format = r.asset.format === "avif" ? "avif" : "webp";
      const dest = r.asset.dest || r.asset.src.replace(/\.[^./]+$/, "") + "." + format;
      return { id: r.id, src: r.asset.src, dest, format };
    });
}

async function loadSharp() {
  try {
    return (await import("sharp")).default;
  } catch {
    return null;
  }
}

function insideRoot(root, rel) {
  const full = path.resolve(root, rel);
  return full === root || full.startsWith(root + path.sep) ? full : null;
}

async function convertWithSharp(sharp, src, dest, format, quality) {
  const image = sharp(src);
  await (format === "avif" ? image.avif({ quality }) : image.webp({ quality })).toFile(dest);
}

function convertWithCli(src, dest, format, quality) {
  // sharp-cli writes <output dir>/<input name>.<format>; the dest name is then checked below.
  const run = spawnSync("bunx", ["sharp-cli", "-i", src, "-o", path.dirname(dest), "-f", format, "-q", String(quality)], {
    stdio: ["ignore", "inherit", "inherit"],
  });
  if (run.status !== 0) throw new Error(`bunx sharp-cli exited with ${run.status}`);
}

function kb(bytes) {
  return (bytes / 1024).toFixed(1) + " KB";
}

async function main() {
  const args = parseArgs(process.argv.slice(2));
  const items = conversions(args.file, args.ids);
  const sharp = args.dryRun ? null : await loadSharp();
  let failed = 0;
  let before = 0;
  let after = 0;
  for (const item of items) {
    const src = insideRoot(args.root, item.src);
    const dest = insideRoot(args.root, item.dest);
    if (!src || !dest || src === dest) {
      console.error(`skip ${item.id}: path outside the checkout or dest equals src`);
      failed += 1;
      continue;
    }
    if (!existsSync(src)) {
      console.error(`skip ${item.id}: missing source ${item.src}`);
      failed += 1;
      continue;
    }
    if (existsSync(dest)) {
      console.log(`exists ${item.dest} (left as is)`);
      continue;
    }
    if (args.dryRun) {
      console.log(`would convert ${item.src} -> ${item.dest}`);
      continue;
    }
    try {
      mkdirSync(path.dirname(dest), { recursive: true });
      if (sharp) await convertWithSharp(sharp, src, dest, item.format, args.quality);
      else convertWithCli(src, dest, item.format, args.quality);
      if (!existsSync(dest)) throw new Error("no output written");
      const a = statSync(src).size;
      const b = statSync(dest).size;
      before += a;
      after += b;
      console.log(`${item.src} -> ${item.dest}: ${kb(a)} -> ${kb(b)} (${a ? Math.round((1 - b / a) * 100) : 0}% smaller)`);
    } catch (error) {
      console.error(`failed ${item.id} ${item.src}: ${error.message}`);
      failed += 1;
    }
  }
  if (before) console.log(`total: ${kb(before)} -> ${kb(after)}, saved ${kb(before - after)}`);
  process.exit(failed ? 1 : 0);
}

main();
