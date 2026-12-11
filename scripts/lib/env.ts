/**
 * Loads `.env.local` (local runs) without overriding variables already set (GitHub Actions
 * passes secrets as real environment variables). Never logs values.
 */
import { existsSync } from "node:fs";
import path from "node:path";

let loaded = false;

export function loadEnv(): void {
  if (loaded) return;
  loaded = true;
  const file = path.join(process.cwd(), ".env.local");
  if (existsSync(file)) process.loadEnvFile(file);
}

/** Returns a non-empty env var or `null`. */
export function optionalEnv(name: string): string | null {
  loadEnv();
  const value = process.env[name]?.trim();
  return value ? value : null;
}
