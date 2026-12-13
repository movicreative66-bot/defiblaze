/**
 * Issuance vs burn of any token that has daily issuance rows, and the comparison between the
 * tokens shown first on their pages (SOL, ETH, CAKE). Server-only (reads data files at build time).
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

export function buildSupplyCompare(): CompareRow[] {
  const rows: CompareRow[] = [];
  for (const token of enabledTokens().filter((t) => t.supplyFirst)) {
    const data = loadTokenData(token.id);
    const sb = supplyBalanceFor(token, data);
    const w = sb ? headlineWindow(sb.windows) : null;
    if (!w) continue;
    rows.push({
      id: token.id,
      symbol: token.symbol,
      name: token.name,
      color: token.brandColor,
      logo: token.logo,
      days: w.days,
      issuance: w.issuance,
      burn: w.burn,
      netUsd: w.net * data.market.price,
      annualPct: w.annualPct,
      coverage: w.issuance > 0 ? (w.burn / w.issuance) * 100 : null,
    });
  }
  return rows.sort((a, b) => (b.annualPct ?? 0) - (a.annualPct ?? 0));
}
