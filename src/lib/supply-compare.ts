/**
 * Issuance vs burn of any token that has daily issuance rows, and the comparison between the
 * tokens that issue and burn (SOL, ETH, CAKE). Server-only (reads data files at build time).
 */
import { enabledTokens, type TokenConfig } from "@/tokens";
import { loadTokenData, type TokenData } from "./data";
import { buildSupplyBalance, type SupplyWindow } from "./series";

/** Supply the yearly % is measured against: SOL's inflation rate is defined on the total supply. */
function supplyFor(token: TokenConfig, data: TokenData): number {
  const m = data.market;
  return token.burn.indexer === "sol-fee-burn" ? (m.totalSupply ?? m.circulatingSupply) : m.circulatingSupply;
}

export function supplyBalanceFor(token: TokenConfig, data: TokenData) {
  const rows = data.ethDaily ?? data.supplyDaily;
  if (!rows) return null;
  return buildSupplyBalance(rows, supplyFor(token, data), token.burn.indexer === "bep20-mint-burn");
}

/** The window the headline uses: 30 days, else the shortest one there is. */
export function headlineWindow(windows: SupplyWindow[]): SupplyWindow | null {
  return windows.find((w) => w.key === "30d") ?? windows[0] ?? null;
}

/**
 * Tokens with real issuance and burn (ETH, SOL, CAKE): the ones compared with each other. JUP,
 * ASTER and SKY show unlocks against buybacks or burns, which is a different measure.
 */
export function issuesAndBurns(token: TokenConfig): boolean {
  const kind = token.burn.indexer;
  return !!token.supplyFirst && (kind === "eth-base-fee" || kind === "sol-fee-burn" || kind === "bep20-mint-burn");
}

export interface CompareRow {
  id: string;
  symbol: string;
  name: string;
  color: string;
  logo?: string;
  days: number;
  /** Average per day, in tokens. */
  issuance: number;
  burn: number;
  /** Net change per day in USD at today's price. */
  netUsd: number;
  annualPct: number | null;
  /** Burn as % of issuance. */
  coverage: number | null;
}

/** `key`: the window to compare; without it, each token's headline window (30 days). */
export function buildSupplyCompare(key?: SupplyWindow["key"]): CompareRow[] {
  const rows: CompareRow[] = [];
  for (const token of enabledTokens().filter(issuesAndBurns)) {
    const data = loadTokenData(token.id);
    const sb = supplyBalanceFor(token, data);
    const w = sb ? (key ? (sb.windows.find((x) => x.key === key) ?? null) : headlineWindow(sb.windows)) : null;
    const base = { id: token.id, symbol: token.symbol, name: token.name, color: token.brandColor, logo: token.logo };
    if (!w) {
      // On the comparison page a token without this window still gets its row ("no data").
      if (key && sb) rows.push({ ...base, days: 0, issuance: 0, burn: 0, netUsd: 0, annualPct: null, coverage: null });
      continue;
    }
    rows.push({
      ...base,
      days: w.days,
      issuance: w.issuance,
      burn: w.burn,
      netUsd: w.net * data.market.price,
      annualPct: w.annualPct,
      coverage: w.issuance > 0 ? (w.burn / w.issuance) * 100 : null,
    });
  }
  return rows.sort((a, b) => (b.annualPct ?? -Infinity) - (a.annualPct ?? -Infinity));
}

export interface CompareSeries {
  id: string;
  symbol: string;
  color: string;
  /** Supply the % is measured against. */
  supply: number;
  dates: string[];
  net: number[];
  /** Batch tokens (CAKE): days a weekly burn closed the week. */
  settled: boolean[] | null;
}

/** Daily net supply change of each compared token over its last `days` days (cumulative chart). */
export function buildCompareSeries(days = 400): CompareSeries[] {
  const out: CompareSeries[] = [];
  for (const token of enabledTokens().filter(issuesAndBurns)) {
    const data = loadTokenData(token.id);
    const sb = supplyBalanceFor(token, data);
    if (!sb || sb.data.dates.length === 0) continue;
    const start = Math.max(0, sb.data.dates.length - days);
    out.push({
      id: token.id,
      symbol: token.symbol,
      color: token.brandColor,
      supply: supplyFor(token, data),
      dates: sb.data.dates.slice(start),
      net: sb.data.net.slice(start),
      settled: sb.data.settled ? sb.data.settled.slice(start) : null,
    });
  }
  return out;
}

export interface PendingRow {
  id: string;
  symbol: string;
  name: string;
  color: string;
  logo?: string;
  /** Burned in the last 30 days (tokens). */
  burned30: number;
  /** Supply not circulating yet (locked, vesting or in reserves), in tokens. */
  pending: number;
  /** `pending` as % of the supply (circulating + pending). */
  pendingPct: number;
  pendingUsd: number;
  /** Years of burns at the last 30 days' pace to remove as much as is still pending. */
  yearsToOffset: number | null;
  /** Where `pending` comes from. */
  source: "cmc" | "wallet";
  /** Next unlock estimated from the measured pattern (HYPE only). */
  next: { date: string; median: number } | null;
}

/**
 * Every token on the site that burns, against the supply that is not circulating yet: CoinMarketCap
 * total − circulating, or for HYPE the locked wallet tracked on-chain. Sorted by pending %.
 */
export function buildPendingUnlocks(): PendingRow[] {
  const rows: PendingRow[] = [];
  for (const token of enabledTokens()) {
    const data = loadTokenData(token.id);
    const m = data.market;
    let pending = 0;
    let source: PendingRow["source"] = "cmc";
    if (data.unlocks) {
      pending = data.unlocks.lockedNow;
      source = "wallet";
    } else if (m.totalSupply != null) {
      pending = Math.max(0, m.totalSupply - m.circulatingSupply);
    } else continue;
    const last = data.kpis.asOfDay;
    const from = new Date(Date.parse(`${last}T00:00:00Z`) - 30 * 86_400_000).toISOString().slice(0, 10);
    const burned30 = data.burns.filter((b) => b.type === "programmatic" && b.date > from && b.date <= last).reduce((s, b) => s + (b.amount ?? 0), 0);
    const perYear = (burned30 / 30) * 365;
    const up = data.unlocks?.upcoming.find((u) => u.median != null);
    rows.push({
      id: token.id,
      symbol: token.symbol,
      name: token.name,
      color: token.brandColor,
      logo: token.logo,
      burned30,
      pending,
      pendingPct: (pending / (m.circulatingSupply + pending)) * 100,
      pendingUsd: pending * m.price,
      yearsToOffset: pending > 0 && perYear > 0 ? pending / perYear : null,
      source,
      next: up ? { date: up.estimatedDate, median: up.median as number } : null,
    });
  }
  return rows.sort((a, b) => b.pendingPct - a.pendingPct);
}

export interface DeflationRow {
  id: string;
  symbol: string;
  name: string;
  color: string;
  logo?: string;
  /** Everything burned so far (tokens) and its value at today's price. */
  burned: number;
  burnedUsd: number;
  /** Tokens ever created: the fixed initial or max supply, else today's total supply + burned. */
  created: number;
  /** `burned` as % of `created`. */
  burnedPct: number;
  /** Supply change per year at the last 30 days' pace, as % of circulating (negative = shrinking). */
  pacePct: number | null;
  /** The pace is net of issuance (ETH, SOL, CAKE) rather than burn only. */
  net: boolean;
}

/** Fixed amount the token started with, when its config says it. */
function createdFixed(token: TokenConfig): number | null {
  const b = token.burn as unknown as Record<string, unknown>;
  for (const k of ["initialSupply", "maxSupply"]) if (typeof b[k] === "number") return b[k] as number;
  return null;
}

/**
 * Every coin on the site that burns, ranked by how much of all the tokens it ever had is already
 * burned; with today's pace (net of issuance for the coins that issue). LINK is left out: it builds a
 * reserve, it does not burn.
 */
export function buildDeflationRanking(): DeflationRow[] {
  const nets = new Map(buildSupplyCompare("30d").map((r) => [r.id, r.annualPct]));
  const rows: DeflationRow[] = [];
  for (const token of enabledTokens()) {
    if (token.burn.indexer === "erc20-reserve") continue;
    const data = loadTokenData(token.id);
    const m = data.market;
    const burned = data.kpis.burn.total.amount;
    const created = createdFixed(token) ?? (m.totalSupply ?? m.circulatingSupply) + burned;
    if (!(created > 0)) continue;
    const last = data.kpis.asOfDay;
    const from = new Date(Date.parse(`${last}T00:00:00Z`) - 30 * 86_400_000).toISOString().slice(0, 10);
    const burned30 = data.burns.filter((b) => b.type === "programmatic" && b.date > from && b.date <= last).reduce((s, b) => s + (b.amount ?? 0), 0);
    const isNet = issuesAndBurns(token) && nets.get(token.id) != null;
    rows.push({
      id: token.id,
      symbol: token.symbol,
      name: token.name,
      color: token.brandColor,
      logo: token.logo,
      burned,
      burnedUsd: burned * m.price,
      created,
      burnedPct: (burned / created) * 100,
      pacePct: isNet ? (nets.get(token.id) as number) : m.circulatingSupply > 0 ? -((burned30 / 30) * 365 * 100) / m.circulatingSupply : null,
      net: isNet,
    });
  }
  return rows.sort((a, b) => b.burnedPct - a.burnedPct);
}
