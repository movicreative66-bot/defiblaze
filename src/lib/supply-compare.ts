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
