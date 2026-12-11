/**
 * meta.json bookkeeping. `updatedAt[source]` is set only by a successful real run of that source;
 * `mock` stays `true` while any source still has no real run (its files may hold Phase 1 test
 * data), so the "test data" banner never disappears too early.
 */
import { MetaSchema, type Meta, type SourceKey } from "../../src/lib/schemas";
import { readData, writeData } from "./io";

const MAX_ERRORS = 20;

function load(tokenId: string): Meta {
  return (
    readData(tokenId, "meta.json", MetaSchema) ?? {
      token: tokenId,
      mock: true,
      updatedAt: { market: null, protocol: null, burns: null },
      errors: [],
    }
  );
}

function save(tokenId: string, meta: Meta) {
  meta.mock = Object.values(meta.updatedAt).some((v) => v === null);
  writeData(tokenId, "meta.json", MetaSchema, meta);
}

export function markUpdated(tokenId: string, sources: SourceKey[], at: Date) {
  const meta = load(tokenId);
  for (const s of sources) meta.updatedAt[s] = at.toISOString();
  save(tokenId, meta);
}

/** Records a failed run. The previous data files are left untouched (SPEC §1). */
export function recordError(tokenId: string, source: SourceKey, error: unknown, at: Date) {
  const meta = load(tokenId);
  const message = error instanceof Error ? error.message : String(error);
  meta.errors = [{ source, at: at.toISOString(), message: message.slice(0, 500) }, ...meta.errors].slice(0, MAX_ERRORS);
  save(tokenId, meta);
}
