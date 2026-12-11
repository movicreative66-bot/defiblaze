// Post-build fix for a Next.js 16.5 static-export bug on Windows.
//
// `next build` (export) names per-segment prefetch files with
// `convertSegmentPathToStaticExportFilename`, which only replaces "/" with ".".
// On Windows the collected segment paths use "\", so the export writes
//   out/<route>/__next.$d$locale/$d$token/__PAGE__.txt
// while the client router requests
//   out/<route>/__next.$d$locale.$d$token.__PAGE__.txt
// This script moves every file found under an `__next.*` directory to the flat
// name the client expects. On Linux/macOS builds there is nothing to fix and
// it exits without changes.
import { promises as fs } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const OUT_DIR = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "out");

async function listFiles(dir) {
  const entries = await fs.readdir(dir, { withFileTypes: true });
  const files = [];
  for (const entry of entries) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) files.push(...(await listFiles(full)));
    else files.push(full);
  }
  return files;
}

async function walk(dir, stats) {
  const entries = await fs.readdir(dir, { withFileTypes: true });
  for (const entry of entries) {
    if (!entry.isDirectory()) continue;
    const full = path.join(dir, entry.name);
    if (!entry.name.startsWith("__next.")) {
      await walk(full, stats);
      continue;
    }
    // `full` is a wrongly nested segment directory: flatten its files.
    for (const file of await listFiles(full)) {
      const rel = path.relative(full, file).split(path.sep).join(".");
      const flat = path.join(dir, `${entry.name}.${rel}`);
      await fs.rename(file, flat);
      stats.moved += 1;
    }
    await fs.rm(full, { recursive: true, force: true });
  }
}

try {
  await fs.access(OUT_DIR);
} catch {
  console.log("[fix-export-segments] no out/ directory, skipping");
  process.exit(0);
}

const stats = { moved: 0 };
await walk(OUT_DIR, stats);
console.log(
  stats.moved > 0
    ? `[fix-export-segments] flattened ${stats.moved} segment prefetch file(s)`
    : "[fix-export-segments] nothing to fix",
);
