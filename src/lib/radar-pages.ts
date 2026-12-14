import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { loadCryptoOpportunities, loadStockOpportunities } from "./data";
import {
  CryptoSeenSchema,
  StockSeenSchema,
  type CryptoItem,
  type OpportunityHistory,
  type StockItem,
} from "./opportunities";

/** One radar asset page: the row to show, the last day it was analyzed and whether that is today. */
export interface RadarAsset<T> {
  slug: string;
  item: T;
  lastSeen: string;
  current: boolean;
}

/** URL piece from a symbol: lowercase letters, digits and dashes ("BRK.B" → "brk-b"). */
export function slugOf(symbol: string): string {
  return symbol
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

/**
 * Stable slugs for a set of assets: the symbol when it is free, otherwise the id (two tokens can
 * share a symbol). Ids are taken in sorted order so the same data always gives the same slugs.
 */
export function assignSlugs(rows: { id: string; symbol: string }[]): Map<string, string> {
  const out = new Map<string, string>();
  const used = new Set<string>();
  const sorted = [...rows].sort((a, b) => a.id.localeCompare(b.id));
  const bySymbol = new Map<string, number>();
  for (const r of sorted) bySymbol.set(slugOf(r.symbol), (bySymbol.get(slugOf(r.symbol)) ?? 0) + 1);
  for (const r of sorted) {
    const base = slugOf(r.symbol);
    const slug = base && bySymbol.get(base) === 1 && !used.has(base) ? base : slugOf(r.id);
    out.set(r.id, slug);
    used.add(slug);
  }
  return out;
}

function readSeen<T>(file: string, parse: (raw: unknown) => T): T | null {
  const full = path.join(process.cwd(), "data", "opportunities", file);
  return existsSync(full) ? parse(JSON.parse(readFileSync(full, "utf8"))) : null;
}

/** Today's rows plus the last snapshot of every asset analyzed before (data/opportunities/*_seen.json). */
function mergeAssets<T extends { id: string }>(
  today: T[],
  date: string,
  seen: Record<string, { lastSeen: string; item: T }> | null,
  symbolOf: (item: T) => string,
): RadarAsset<T>[] {
  const rows = new Map<string, { item: T; lastSeen: string; current: boolean }>();
  for (const [id, s] of Object.entries(seen ?? {})) rows.set(id, { item: s.item, lastSeen: s.lastSeen, current: false });
  for (const item of today) rows.set(item.id, { item, lastSeen: date, current: true });
  const slugs = assignSlugs([...rows.values()].map((r) => ({ id: r.item.id, symbol: symbolOf(r.item) })));
  return [...rows.values()]
    .map((r) => ({ ...r, slug: slugs.get(r.item.id) as string }))
    .sort((a, b) => a.slug.localeCompare(b.slug));
}

export function loadRadarCrypto() {
  const loaded = loadCryptoOpportunities();
  const seen = readSeen("crypto_seen.json", (raw) => CryptoSeenSchema.parse(raw));
  const assets = mergeAssets<CryptoItem>(loaded?.data.items ?? [], loaded?.data.date ?? "", seen, (i) => i.symbol);
  return { assets, today: loaded?.data.items ?? [], history: loaded?.history ?? [], updatedAt: loaded?.data.updatedAt ?? null };
}

export function loadRadarStocks() {
  const loaded = loadStockOpportunities();
  const seen = readSeen("stocks_seen.json", (raw) => StockSeenSchema.parse(raw));
  const assets = mergeAssets<StockItem>(loaded?.data.items ?? [], loaded?.data.date ?? "", seen, (i) => i.id);
  return { assets, today: loaded?.data.items ?? [], history: loaded?.history ?? [], updatedAt: loaded?.data.updatedAt ?? null };
}

/** Days HOT and near (one missing base) in the stored history, and the last day listed. */
export function historyStats(history: OpportunityHistory, id: string) {
  let hot = 0;
  let near = 0;
  let lastListed: string | null = null;
  for (const h of history) {
    const isHot = h.hot.includes(id);
    const isNear = h.near.includes(id);
    if (isHot) hot += 1;
    if (isNear) near += 1;
    if (isHot || isNear) lastListed = h.date;
  }
  return { days: history.length, since: history[0]?.date ?? null, hot, near, lastListed };
}

/**
 * Up to `max` rows to compare against: the asset's sector, cheapest first; when the sector is too
 * small, the assets closest to it in valuation score. The asset itself is always included.
 */
export function peersOf<T extends { id: string; valuationScore: number | null }>(
  item: T,
  today: T[],
  sameSector: (a: T) => boolean,
  max = 8,
): { rows: T[]; bySector: boolean } {
  const score = (a: T) => a.valuationScore ?? 101;
  const sector = today.filter(sameSector);
  const bySector = sector.filter((a) => a.id !== item.id).length >= 2;
  let rows = bySector
    ? sector
    : [...today].sort((a, b) => Math.abs(score(a) - score(item)) - Math.abs(score(b) - score(item))).slice(0, max);
  if (!rows.some((a) => a.id === item.id)) rows = [item, ...rows];
  rows = [...rows].sort((a, b) => score(a) - score(b));
  if (rows.length > max) {
    const idx = rows.findIndex((a) => a.id === item.id);
    const start = Math.max(0, Math.min(idx - Math.floor(max / 2), rows.length - max));
    rows = rows.slice(start, start + max);
  }
  return { rows, bySector };
}

let cryptoSlugCache: Map<string, string> | null = null;
let stockSlugCache: Map<string, string> | null = null;

/** Token id → slug of its radar page (built once per build). */
export function cryptoSlugs(): Map<string, string> {
  cryptoSlugCache ??= new Map(loadRadarCrypto().assets.map((a) => [a.item.id, a.slug]));
  return cryptoSlugCache;
}

/** Ticker → slug of its radar page (built once per build). */
export function stockSlugs(): Map<string, string> {
  stockSlugCache ??= new Map(loadRadarStocks().assets.map((a) => [a.item.id, a.slug]));
  return stockSlugCache;
}
