/**
 * Build-time loader for the whale portal (/whales and the home block). Reads data/whales/*.json written by the
 * robot (scripts/fetch-whales-*.ts, scripts/whales-daily.ts), validated with zod: a malformed file fails the build.
 * A chain whose files do not exist yet (before its first run) is simply left out.
 */
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import type { z } from "zod";
import { AccumulationFileSchema, FlowsSchema, type Accumulation, type Flow } from "./whales-accumulation";
import { MovesSchema, WHALE_CHAINS, WalletsSchema, WhaleStateSchema, type Move, type Wallet, type WhaleChain, type WhaleState } from "./whales";

const DIR = path.join(process.cwd(), "data", "whales");

function read<T extends z.ZodType>(name: string, schema: T): z.infer<T> | null {
  const file = path.join(DIR, name);
  if (!existsSync(file)) return null;
  const parsed = schema.safeParse(JSON.parse(readFileSync(file, "utf8")));
  if (!parsed.success) throw new Error(`Invalid data file data/whales/${name}: ${parsed.error.message}`);
  return parsed.data;
}

export interface WhaleData {
  moves: Move[];
  wallets: Wallet[];
  states: Partial<Record<WhaleChain, WhaleState>>;
  accumulation: { updatedAt: string; rows: Accumulation[] } | null;
  flows: Flow[];
  /** Newest run of any chain. */
  updatedAt: string | null;
}

let cache: WhaleData | null = null;

export function loadWhales(): WhaleData {
  if (cache) return cache;
  const moves: Move[] = [];
  const wallets: Wallet[] = [];
  const states: WhaleData["states"] = {};
  for (const c of WHALE_CHAINS) {
    moves.push(...(read(`${c}_moves.json`, MovesSchema) ?? []));
    wallets.push(...(read(`${c}_wallets.json`, WalletsSchema) ?? []));
    const s = read(`${c}_state.json`, WhaleStateSchema);
    if (s) states[c] = s;
  }
  moves.sort((a, b) => b.time.localeCompare(a.time) || b.usd - a.usd);
  wallets.sort((a, b) => b.valueUsd - a.valueUsd);
  const updatedAt =
    Object.values(states)
      .map((s) => s?.updatedAt)
      .filter((d): d is string => !!d)
      .sort()
      .pop() ?? null;
  cache = { moves, wallets, states, accumulation: read("accumulation.json", AccumulationFileSchema), flows: read("exchange_flows.json", FlowsSchema) ?? [], updatedAt };
  return cache;
}
