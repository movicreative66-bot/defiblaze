/**
 * Issuance vs burn of any token that has daily issuance rows, and the comparison between the
 * tokens that issue and burn (SOL, ETH, CAKE). Server-only (reads data files at build time).
 */
import { enabledTokens, type TokenConfig } from "@/tokens";
import { loadTokenData, type TokenData } from "./data";
import { buildSupplyBalance, type SupplyWindow } from "./series";

/** Supply the yearly % is measured against: SOL's inflation rate is defined on the total supply. */
export function supplyFor(token: TokenConfig, data: TokenData): number {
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
  /** "issue": daily issuance (ETH, SOL, CAKE); "unlock": what enters is unlocked supply, if any. */
  kind: "issue" | "unlock";
  /** What enters circulation was measured over the window (false: unlocks not saved yet). */
  inMeasured: boolean;
  /** How the row is measured, for its note. */
  note: "issue" | "noIssue" | "wallet" | "cmc" | "unmeasured";
  /** What leaves: burned, or bought back and kept (JUP). */
  outKind: "burn" | "buyback";
}

const ISSUE = { kind: "issue", inMeasured: true, note: "issue", outKind: "burn" } as const;
const WINDOW_DAYS: Record<SupplyWindow["key"], number> = { "7d": 7, "30d": 30, "90d": 90, "1y": 365 };
const DAY_MS = 86_400_000;
const addDays = (d: string, n: number) => new Date(Date.parse(`${d}T00:00:00Z`) + n * DAY_MS).toISOString().slice(0, 10);

/**
 * A token without daily issuance over the last n days: what left circulation (burns, and JUP's
 * buybacks kept by the Litterbox) against what entered (unlocks). Same sources as the yearly
 * ranking: HYPE's unlocks from its locked wallet, the rest from the CoinMarketCap circulating supply
 * the site saves daily (from 2026-12-13, so longer windows say the unlocks were not measured).
 * One-off lump sums are left out (they are not a pace), except BNB's quarterly Auto-Burns.
 */
function unlockRow(token: TokenConfig, n: number): CompareRow | null {
  const data = loadTokenData(token.id);
  const m = data.market;
  const to = data.kpis.asOfDay;
  const price = new Map(data.prices.map((p) => [p.date, p.price]));
  const measuredFrom = data.kpis.burn.measuredFrom;
  const trust = token.burn.indexer === "spl-buyback-trust";
  let from = addDays(to, -(n - 1));
  // Days before on-chain reading: DefiLlama USD of what is bought to be burned ÷ that day's price.
  const backfill = token.yearBackfill && measuredFrom && measuredFrom > from ? token.yearBackfill : null;
  if (!trust && !backfill) {
    const start = measuredFrom ?? data.burns.map((b) => b.date).sort()[0];
    if (!start) return null;
    if (start > from) from = start;
  }
  const days = Math.round((Date.parse(to) - Date.parse(from)) / DAY_MS) + 1;
  if (days < 3) return null;

  let out = 0;
  for (const b of data.burns) {
    if (b.date < from || b.date > to) continue;
    if (b.type === "programmatic" || (token.id === "bnb" && b.date > "2026-01-01")) out += b.amount ?? 0;
  }
  for (const r of data.protocol) {
    const px = price.get(r.date);
    if (!px || r.date < from || r.date > to) continue;
    if (backfill && measuredFrom && r.date < measuredFrom) {
      const usd = backfill === "buybacks" ? r.buybacks : r.protocolFees;
      if (usd) out += usd / px;
    }
    if (trust && r.buybacks) out += r.buybacks / px;
  }

  let inflow: number | null = null;
  let note: CompareRow["note"];
  const pendingShare = m.totalSupply != null && m.totalSupply > 0 ? (m.totalSupply - m.circulatingSupply) / m.totalSupply : 0;
  if (data.unlocks) {
    inflow = sumOf(data.unlocks.history.filter((h) => h.date >= from && h.date <= to).map((h) => h.amount));
    note = "wallet";
  } else if (token.noUnlocks || pendingShare <= 0.0005) {
    inflow = 0;
    note = "noIssue";
  } else {
    const first = data.circulatingDaily?.filter((r) => r.date <= from).at(-1);
    if (first) {
      inflow = Math.max(0, m.circulatingSupply - first.circulating);
      note = "cmc";
    } else note = "unmeasured";
  }

  const issuance = (inflow ?? 0) / days;
  const burn = out / days;
  const supply = m.circulatingSupply;
  return {
    id: token.id,
    symbol: token.symbol,
    name: token.name,
    color: token.brandColor,
    logo: token.logo,
    days,
    issuance,
    burn,
    netUsd: (issuance - burn) * m.price,
    annualPct: supply > 0 ? (((issuance - burn) * 365) / supply) * 100 : null,
    coverage: inflow ? (out / inflow) * 100 : null,
    kind: "unlock",
    inMeasured: inflow !== null,
    note,
    outKind: trust ? "buyback" : "burn",
  };
}

/**
 * Every coin on the site for the comparison page: first the ones that issue and burn, then the
 * rest (burns and buybacks against unlocks, from 30 days), each group most inflationary first. LINK is left out:
 * it builds a reserve, it does not burn.
 */
export function buildSupplyCompareAll(key: SupplyWindow["key"]): CompareRow[] {
  // Their burns come in batches (ASTER every 14 days, BNB every quarter): a week says little.
  if (key === "7d") return buildSupplyCompare(key);
  const others = enabledTokens()
    .filter((tk) => !issuesAndBurns(tk) && tk.burn.indexer !== "erc20-reserve")
    .map((tk) => unlockRow(tk, WINDOW_DAYS[key]))
    .filter((r): r is CompareRow => r !== null)
    .sort((a, b) => (b.annualPct ?? -Infinity) - (a.annualPct ?? -Infinity));
  return [...buildSupplyCompare(key), ...others];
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
      if (key && sb) rows.push({ ...base, ...ISSUE, days: 0, issuance: 0, burn: 0, netUsd: 0, annualPct: null, coverage: null });
      continue;
    }
    rows.push({
      ...base,
      ...ISSUE,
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
  /** Burned in the year so far (tokens) and its value at today's price. */
  burned: number;
  burnedUsd: number;
  /** Issued in the year so far (ETH, SOL, CAKE), else 0. */
  issued: number;
  /** Bought back and kept, not burned (JUP), approx. at each day's price; counts as out of circulation. */
  bought: number;
  /**
   * Unlocked into circulation: HYPE from its locked wallet (exact), the rest from the rise of the
   * CoinMarketCap circulating supply since the site saves it daily. Null when the coin has no
   * pending supply or no reading yet.
   */
  unlocked: number | null;
  unlockedFrom: string | null;
  unlockSource: "wallet" | "cmc" | null;
  /** Supply change over the year so far as % of the supply on Jan 1 (negative = shrank). */
  changePct: number;
  /** The change is net of issuance (ETH, SOL, CAKE) rather than burn only. */
  net: boolean;
  /** Burns are exact (read on-chain) only from this day; the days before are estimated from buybacks. */
  burnedFrom?: string | null;
  /** Part of the figure is estimated (ETH: burn before Dec 2026 and issuance outside the measured days). */
  estimated: boolean;
  /** Period covered: from Jan 1 (or the start of measurement, for partial rows) to the last day. */
  from: string;
  to: string;
}

export interface DeflationRanking {
  year: number;
  /** Coins measured over the whole year so far, most deflationary first. */
  ranked: DeflationRow[];
  /** Coins measured only since later in the year: shown apart, not ranked. */
  partial: DeflationRow[];
}

const sumOf = (xs: number[]) => xs.reduce((a, b) => a + b, 0);

/**
 * Which coin shrank most this calendar year: supply change from Jan 1 to the last day with data, as
 * % of the supply on Jan 1. Net of issuance for ETH, SOL and CAKE; burn only for the rest (unlocks
 * are not counted: they are in the pending unlocks box). The year follows the data, so on Jan 1 it
 * starts over. Coins without daily data since Jan 1 are listed apart with what was measured. LINK
 * is left out: it builds a reserve, it does not burn.
 */
export function buildDeflationRanking(): DeflationRanking {
  const tokens = enabledTokens().filter((tk) => tk.burn.indexer !== "erc20-reserve");
  const year = Math.max(...tokens.map((tk) => Number(loadTokenData(tk.id).kpis.asOfDay.slice(0, 4))));
  const start = `${year}-01-01`;
  const ranked: DeflationRow[] = [];
  const partial: DeflationRow[] = [];
  for (const token of tokens) {
    const data = loadTokenData(token.id);
    const m = data.market;
    const base = { id: token.id, symbol: token.symbol, name: token.name, color: token.brandColor, logo: token.logo };
    const supplyNow = supplyFor(token, data);
    const to = data.kpis.asOfDay;

    if (issuesAndBurns(token)) {
      const sb = supplyBalanceFor(token, data);
      if (!sb) continue;
      const d = sb.data;
      // CAKE burns weekly: stop at the last weekly burn so a week of issuance does not count unburned.
      const end = d.settled ? d.settled.lastIndexOf(true) : d.dates.length - 1;
      const i0 = d.dates.findIndex((x) => x >= start);
      let burned: number;
      let issued: number;
      let estimated = false;
      let toDay = d.dates[end] ?? to;
      if (i0 >= 0 && d.dates[i0] === start && i0 <= end) {
        burned = sumOf(d.burn.slice(i0, end + 1));
        issued = sumOf(d.issuance.slice(i0, end + 1));
        estimated = d.estimated.slice(i0, end + 1).some(Boolean);
      } else if (data.ethDaily) {
        // ETH: burn is known for every day (estimated before Dec 2026); issuance only for the last
        // measured days, so the rest of the year uses their daily average.
        const rows = data.ethDaily.filter((r) => r.date >= start && r.burned != null);
        if (rows.length === 0) continue;
        burned = sumOf(rows.map((r) => r.burned as number));
        const withIss = rows.filter((r) => r.issuance != null);
        if (withIss.length === 0) continue;
        const avg = sumOf(withIss.map((r) => r.issuance as number)) / withIss.length;
        issued = sumOf(withIss.map((r) => r.issuance as number)) + avg * (rows.length - withIss.length);
        estimated = true;
        toDay = rows.at(-1)!.date;
      } else continue;
      const netChange = issued - burned;
      ranked.push({
        ...base,
        burned,
        burnedUsd: burned * m.price,
        issued,
        bought: 0,
        unlocked: null,
        unlockedFrom: null,
        unlockSource: null,
        changePct: (netChange / (supplyNow - netChange)) * 100,
        net: true,
        estimated,
        from: start,
        to: toDay,
      });
      continue;
    }

    const measuredFrom = data.kpis.burn.measuredFrom;
    const firstDay = data.burns.map((b) => b.date).sort()[0];
    // JUP: the Litterbox Trust burned nothing since Oct 2025 (checked on-chain, 2026-12-13) and its
    // buybacks have daily history, so its year is complete apart from the earlier lump sum.
    const trust = token.burn.indexer === "spl-buyback-trust";
    // Coins read day by day only since later in the year: the days before come from a DefiLlama USD
    // series of what is bought to be burned (approx.), when the token config names one.
    const backfill = token.yearBackfill && measuredFrom && measuredFrom > start ? token.yearBackfill : null;
    const full = trust || !!backfill || (!measuredFrom && firstDay !== undefined && firstDay <= start);
    const from = full ? start : (measuredFrom ?? firstDay ?? to);
    // Lump sums dated on the first measured day stand for everything before it: never this year's.
    const rows = data.burns.filter(
      (b) => b.date >= from && b.date <= to && ((full && !trust && !backfill) || b.type === "programmatic"),
    );
    let burned = sumOf(rows.map((b) => b.amount ?? 0));
    let estimatedBurn = false;
    if (backfill && measuredFrom) {
      const price = new Map(data.prices.map((p) => [p.date, p.price]));
      for (const r of data.protocol) {
        const usdSpent = backfill === "buybacks" ? r.buybacks : r.protocolFees;
        const px = price.get(r.date);
        if (r.date >= start && r.date < measuredFrom && usdSpent && px) burned += usdSpent / px;
      }
      estimatedBurn = true;
    }

    // Buyback-trust tokens (JUP): what was bought and kept also leaves circulation.
    let bought = 0;
    if (token.burn.indexer === "spl-buyback-trust") {
      const price = new Map(data.prices.map((p) => [p.date, p.price]));
      for (const r of data.protocol) {
        const px = price.get(r.date);
        if (r.date >= from && r.date <= to && r.buybacks && px) bought += r.buybacks / px;
      }
    }

    // Unlocks: only coins with supply still to enter circulation.
    let unlocked: number | null = null;
    let unlockedFrom: string | null = null;
    let unlockSource: DeflationRow["unlockSource"] = null;
    const pendingShare = m.totalSupply != null && m.totalSupply > 0 ? (m.totalSupply - m.circulatingSupply) / m.totalSupply : 0;
    if (data.unlocks) {
      unlocked = sumOf(data.unlocks.history.filter((h) => h.date >= from && h.date <= to).map((h) => h.amount));
      unlockedFrom = from;
      unlockSource = "wallet";
    } else if (!token.noUnlocks && pendingShare > 0.0005 && data.circulatingDaily) {
      const days = data.circulatingDaily.filter((r) => r.date >= from);
      const first = days[0];
      if (first) {
        unlocked = Math.max(0, m.circulatingSupply - first.circulating);
        unlockedFrom = first.date;
        unlockSource = "cmc";
      }
    }

    const netChange = (unlocked ?? 0) - burned - bought;
    const startSupply = m.circulatingSupply - netChange;
    const row: DeflationRow = {
      ...base,
      burned,
      burnedUsd: burned * m.price,
      issued: 0,
      bought,
      unlocked,
      unlockedFrom,
      unlockSource,
      changePct: startSupply > 0 ? (netChange / startSupply) * 100 : 0,
      net: false,
      estimated: estimatedBurn,
      burnedFrom: backfill && measuredFrom ? measuredFrom : null,
      from,
      to,
    };
    (full ? ranked : partial).push(row);
  }
  ranked.sort((a, b) => a.changePct - b.changePct);
  partial.sort((a, b) => a.changePct - b.changePct);
  return { year, ranked, partial };
}
