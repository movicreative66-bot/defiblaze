/** Reading and writing data/<token>/*.json, always validated with the zod contracts. */
import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import path from "node:path";
import type { z } from "zod";

export function dataDir(tokenId: string): string {
  return path.join(process.cwd(), "data", tokenId);
}

/** Reads and validates a data file. Returns `null` if the file does not exist. */
export function readData<T extends z.ZodType>(tokenId: string, file: string, schema: T): z.infer<T> | null {
  const full = path.join(dataDir(tokenId), file);
  if (!existsSync(full)) return null;
  const parsed = schema.safeParse(JSON.parse(readFileSync(full, "utf8")));
  if (!parsed.success) throw new Error(`Invalid data/${tokenId}/${file}: ${parsed.error.message}`);
  return parsed.data;
}

/**
 * Validates and writes a data file atomically (temp file + rename), so a crash never leaves a
 * half-written file. Arrays are written one row per line to keep git diffs readable.
 */
export function writeData<T extends z.ZodType>(tokenId: string, file: string, schema: T, value: z.infer<T>): void {
  const data = schema.parse(value);
  const dir = dataDir(tokenId);
  mkdirSync(dir, { recursive: true });
  const body = Array.isArray(data)
    ? data.length
      ? `[\n${data.map((r) => JSON.stringify(r)).join(",\n")}\n]\n`
      : "[]\n"
    : `${JSON.stringify(data, null, 2)}\n`;
  const full = path.join(dir, file);
  const tmp = `${full}.tmp`;
  writeFileSync(tmp, body);
  renameSync(tmp, full);
}
