/**
 * Every data file of a Hyperliquid token (today: HYPE), in one run:
 *
 * - Burns: Assistance Fund buys of the token, read from its fills (fund_buys.json →
 *   burns_daily.json). The info API only serves the 10,000 most recent fills, so the daily history
 *   starts on the first complete day of the first run and grows from there. Everything burned
 *   before that (fund balance + supply destroyed as gas) is one "accumulated earlier" row, computed
 *   from the live fund balance and total supply, so the total is always exact.
 * - Market: price, 24h change and circulating supply from the official API (tokenDetails).
 * - Protocol: fees and revenue (DefiLlama, free API), TVL (DefiLlama), volume (official rolling
 *   24h, stored once per UTC day).
 * - Unlocks: the core contributors wallet's outgoing transfers, grouped per month (unlocks.json),
 *   plus an estimate of the next months marked as such.
 *
 * If a required source fails, nothing is overwritten and the error is recorded in meta.json.
 *
 * Run: npm run fetch:hyperliquid [-- <tokenId>]
 */
import { addDays, monthKey, toDay } from "../src/lib/dates";
import {
  BurnsDailySchema,
  ChainsDailySchema,
  FundBuysSchema,
  HyperliquidStateSchema,
  MarketSchema,
  PriceDailySchema,
  ProtocolDailySchema,
  UnlocksSchema,
  type BurnRow,
  type FundBuy,
  type HyperliquidState,
  type Market,
  type ProtocolDailyRow,
  type Unlocks,
} from "../src/lib/schemas";
import { getToken } from "../src/tokens";
import type { HyperliquidBurnConfig, UnlockConfig } from "../src/tokens/types";
import { fetchFeesSeries, fetchPriceHistory, fetchProtocol } from "./lib/defillama";
import { fillsSince, ledgerSince, spotBalance, stakedBalance, tokenDetails, volume24h, type Fill } from "./lib/hyperliquid";
import { readData, writeData } from "./lib/io";
import { markUpdated, recordError } from "./lib/meta";

const HOUR = 3_600_000;
/** The fund trades every few minutes: a longer jump when resuming means the API dropped fills. */
const GAP_MS = 6 * HOUR;
/** On the first run, ask for this far back; the API answers from its oldest stored fill. */
const FIRST_RUN_LOOKBACK_MS = 60 * 24 * HOUR;
/** Volume snapshots are taken by the first run of each UTC day, if it starts before 03:00. */
const SNAPSHOT_HOURS = 3;
/** Months of measured unlocks used for the estimate, and months estimated ahead. */
const UNLOCK_BASIS = 6;
const UNLOCK_AHEAD = 6;

/** Exact decimal sum (8 decimals, HYPE's wei decimals) to avoid float drift over many fills. */
const SCALE = 100_000_000n;
function toUnits(s: string): bigint {
  const [i, f = ""] = s.split(".");
  return BigInt(i) * SCALE + BigInt((f + "00000000").slice(0, 8));
}
function fromUnits(u: bigint): string {
  const neg = u < 0n;
  const a = neg ? -u : u;
  const frac = (a % SCALE).toString().padStart(8, "0").replace(/0+$/, "");
  return `${neg ? "-" : ""}${a / SCALE}${frac ? `.${frac}` : ""}`;
}

/** Tokens the fund received from a buy fill: size, minus the fee when it was paid in the token. */
function buyFromFill(f: Fill, coin: string): FundBuy {
  const received = toUnits(f.sz) - (f.feeToken === coin ? toUnits(f.fee) : 0n);
  return { id: `${f.time}:${f.oid}`, time: f.time, date: toDay(new Date(f.time)), amount: fromUnits(received < 0n ? 0n : received) };
}

async function readBurns(config: HyperliquidBurnConfig, symbol: string, prev: HyperliquidState | null, prevBuys: FundBuy[], now: Date) {
  const start = prev ? prev.lastFillTime : now.getTime() - FIRST_RUN_LOOKBACK_MS;
  const fills = await fillsSince(config.fund, start);
  const buys = fills.filter((f) => f.coin === config.spotPair && f.side === "B").map((f) => buyFromFill(f, symbol));

  const gaps = [...(prev?.gaps ?? [])];
  let measuredFrom: string;
  if (!prev) {
    if (fills.length === 0) throw new Error("Hyperliquid: no Assistance Fund fills returned");
    // The oldest day returned is cut by the API's limit: daily data starts the day after it.
    measuredFrom = addDays(toDay(new Date(fills[0].time)), 1);
  } else {
    measuredFrom = prev.measuredFrom;
    const first = fills[0]?.time;
    if (first !== undefined && first - prev.lastFillTime > GAP_MS) {
      gaps.push({ from: new Date(prev.lastFillTime).toISOString(), to: new Date(first).toISOString() });
    }
  }

  const byId = new Map(prevBuys.map((b) => [b.id, b]));
  for (const b of buys) if (b.date >= measuredFrom) byId.set(b.id, b);
  const allBuys = [...byId.values()].sort((a, b) => a.time - b.time || a.id.localeCompare(b.id));
  const lastFillTime = fills.length ? Math.max(prev?.lastFillTime ?? 0, ...fills.map((f) => f.time)) : (prev?.lastFillTime ?? now.getTime());
  return { allBuys, measuredFrom, gaps, lastFillTime };
}

/** Days touched by a gap have incomplete buys: they get no daily row. */
function gapDays(gaps: { from: string; to: string }[]): Set<string> {
  const out = new Set<string>();
  for (const g of gaps) for (let d = toDay(new Date(g.from)); d <= toDay(new Date(g.to)); d = addDays(d, 1)) out.add(d);
  return out;
}

function burnRows(
  config: HyperliquidBurnConfig,
  buys: FundBuy[],
  measuredFrom: string,
  coveredThrough: string,
  skip: Set<string>,
  burnedNow: bigint,
): { rows: BurnRow[]; earlier: number } {
  const perDay = new Map<string, bigint>();
  let closed = 0n; // buys in the daily rows
  let open = 0n; // buys of the still-open day (they belong to tomorrow's row)
  for (const b of buys) {
    const u = toUnits(b.amount);
    if (b.date > coveredThrough) {
      open += u;
      continue;
    }
    if (skip.has(b.date)) continue;
    perDay.set(b.date, (perDay.get(b.date) ?? 0n) + u);
    closed += u;
  }
  const rows: BurnRow[] = [...perDay]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([date, u]) => ({ date, chain: config.chain, amount: Number(fromUnits(u)), type: "programmatic" as const }));
  // Everything burned up to the end of `coveredThrough` that is not in a daily row: the fund's
  // balance before the first measured day, buys inside gaps, and supply destroyed as gas.
  // Dated on the first measured day.
  const earlierUnits = burnedNow - open - closed;
  const earlier = Number(fromUnits(earlierUnits < 0n ? 0n : earlierUnits));
  rows.unshift({ date: measuredFrom, chain: config.chain, amount: earlier, type: "one_time" });
  return { rows, earlier };
}

async function readUnlocks(cfg: UnlockConfig, symbol: string, now: Date): Promise<Unlocks> {
  const wallet = cfg.wallet.toLowerCase();
  const [ledger, staked, spot] = await Promise.all([
    ledgerSince(cfg.wallet, 0),
    stakedBalance(cfg.wallet),
    spotBalance(cfg.wallet, symbol),
  ]);
  type Month = { date: string; units: bigint; transfers: number; recipients: Set<string> };
  const months = new Map<string, Month>();
  for (const r of ledger) {
    const d = r.delta;
    if ((d.type !== "spotTransfer" && d.type !== "send") || d.token !== symbol || !d.amount) continue;
    if (d.user?.toLowerCase() !== wallet || !d.destination || d.destination.toLowerCase() === wallet) continue;
    const date = toDay(new Date(r.time));
    const key = monthKey(date);
    const m = months.get(key) ?? { date, units: 0n, transfers: 0, recipients: new Set<string>() };
    m.units += toUnits(d.amount);
    m.transfers++;
    m.recipients.add(d.destination.toLowerCase());
    if (date < m.date) m.date = date;
    months.set(key, m);
  }
  const history = [...months]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([month, m]) => ({
      month,
      date: m.date,
      amount: Number(fromUnits(m.units)),
      transfers: m.transfers,
      recipients: m.recipients.size,
    }));

  // Estimate: same day of the month as the recent unlocks (median), amounts within their range.
  const basis = history.slice(-UNLOCK_BASIS);
  const median = (xs: number[]) => {
    const s = [...xs].sort((a, b) => a - b);
    return s.length ? (s.length % 2 ? s[(s.length - 1) / 2] : (s[s.length / 2 - 1] + s[s.length / 2]) / 2) : null;
  };
  const dom = Math.round(median(basis.map((h) => Number(h.date.slice(8, 10)))) ?? 6);
  const amounts = basis.map((h) => h.amount);
  const today = toDay(now);
  const thisMonth = monthKey(today);
  const lastMonth = history.at(-1)?.month;
  // Start with the current month unless it already had its unlock.
  let cursor = lastMonth === thisMonth ? addMonth(thisMonth) : thisMonth;
  const upcoming: Unlocks["upcoming"] = [];
  for (let i = 0; i < UNLOCK_AHEAD; i++) {
    const day = Math.min(dom, daysInMonth(cursor));
    upcoming.push({
      month: cursor,
      estimatedDate: `${cursor}-${String(day).padStart(2, "0")}`,
      low: amounts.length >= 3 ? Math.min(...amounts) : null,
      median: amounts.length >= 3 ? median(amounts) : null,
      high: amounts.length >= 3 ? Math.max(...amounts) : null,
    });
    cursor = addMonth(cursor);
  }

  return {
    asOf: now.toISOString(),
    wallet: cfg.wallet,
    genesisAmount: cfg.genesisAmount,
    lockedNow: staked + spot,
    history,
    upcoming,
    basisMonths: amounts.length >= 3 ? amounts.length : 0,
  };
}

function addMonth(month: string): string {
  const [y, m] = month.split("-").map(Number);
  return m === 12 ? `${y + 1}-01` : `${y}-${String(m + 1).padStart(2, "0")}`;
}
function daysInMonth(month: string): number {
  const [y, m] = month.split("-").map(Number);
  return new Date(Date.UTC(y, m, 0)).getUTCDate();
}

async function main() {
  const tokenId = process.argv[2] ?? "hype";
  const token = getToken(tokenId);
  if (!token) throw new Error(`Unknown token ${tokenId}`);
  const config = token.burn;
  if (config.indexer !== "hyperliquid-assistance-fund") throw new Error(`${tokenId} is not a Hyperliquid token`);
  const now = new Date();
  const today = toDay(now);
  const yesterday = addDays(today, -1);
  const { defillamaSlug, priceId } = token.sources;

  const prevState = readData(tokenId, "hyperliquid_state.json", HyperliquidStateSchema);
  const prevBuys = readData(tokenId, "fund_buys.json", FundBuysSchema) ?? [];

  let fetched;
  try {
    const [burns, details, fundBalance, vol, fees, revenue, protocol, priceHistory, unlocks] = await Promise.all([
      readBurns(config, token.symbol, prevState, prevBuys, now),
      tokenDetails(config.tokenId),
      spotBalance(config.fund, token.symbol),
      volume24h(),
      fetchFeesSeries(defillamaSlug, "dailyFees", today),
      fetchFeesSeries(defillamaSlug, "dailyRevenue", today),
      fetchProtocol(defillamaSlug, today),
      fetchPriceHistory(priceId, token.sources.priceFrom, today),
      token.unlocks ? readUnlocks(token.unlocks, token.symbol, now) : Promise.resolve(null),
    ]);
    fetched = { burns, details, fundBalance, vol, fees, revenue, protocol, priceHistory, unlocks };
  } catch (e) {
    recordError(tokenId, "market", e, now);
    throw e;
  }
  const { burns, details, fundBalance, vol, fees, revenue, protocol, priceHistory, unlocks } = fetched;

  // ---------- burns ----------
  const burnedNow =
    toUnits(fundBalance.toFixed(8)) + toUnits(Math.max(0, config.maxSupply - details.totalSupply).toFixed(8));
  const { rows: burnRowsOut, earlier } = burnRows(
    config,
    burns.allBuys,
    burns.measuredFrom,
    yesterday,
    gapDays(burns.gaps),
    burnedNow,
  );

  // ---------- volume snapshots ----------
  const snapshots = [...(prevState?.volumeSnapshots ?? [])];
  if (now.getUTCHours() < SNAPSHOT_HOURS && !snapshots.some((s) => s.day === yesterday)) {
    snapshots.push({ day: yesterday, at: now.toISOString(), perp: vol.perp, spot: vol.spot });
  }
  snapshots.sort((a, b) => a.day.localeCompare(b.day));
  const volumeByDay = new Map(snapshots.map((s) => [s.day, s.perp + s.spot]));

  // ---------- protocol_daily.json ----------
  const days = new Set<string>([...fees.keys(), ...revenue.keys(), ...protocol.tvl.keys(), ...volumeByDay.keys()]);
  const protocolRows: ProtocolDailyRow[] = [...days].sort().map((date) => ({
    date,
    volume: volumeByDay.get(date) ?? null,
    swapFees: fees.get(date) ?? null,
    protocolFees: revenue.get(date) ?? null,
    tvl: protocol.tvl.get(date) ?? null,
  }));

  // ---------- price_daily.json ----------
  const priceRows = [...priceHistory].sort(([a], [b]) => a.localeCompare(b)).map(([date, price]) => ({ date, price }));

  // ---------- market.json ----------
  const price = details.price;
  const priceChange24hPct = details.prevDayPrice > 0 ? ((price - details.prevDayPrice) / details.prevDayPrice) * 100 : null;
  const closedVolume = volumeByDay.get(yesterday);
  const market: Market = {
    asOf: now.toISOString(),
    price,
    priceChange24hPct,
    marketCap: price * details.circulatingSupply,
    marketCapChange24hPct: priceChange24hPct,
    circulatingSupply: details.circulatingSupply,
    marketCapMethod: "official_supply",
    // Last closed day when its snapshot exists; otherwise the live rolling 24h.
    volume24h: closedVolume ?? vol.perp + vol.spot,
    volume24hPrev: closedVolume !== undefined ? (volumeByDay.get(addDays(yesterday, -1)) ?? null) : null,
    // DefiLlama closes a day hours after UTC midnight: use the newest closed day, never a missing one as 0.
    swapFees24h: fees.get(fees.has(yesterday) ? yesterday : addDays(yesterday, -1)) ?? 0,
    swapFees24hPrev: fees.get(addDays(fees.has(yesterday) ? yesterday : addDays(yesterday, -1), -1)) ?? null,
    protocolFees24h: revenue.get(revenue.has(yesterday) ? yesterday : addDays(yesterday, -1)) ?? 0,
    protocolFees24hPrev: revenue.get(addDays(revenue.has(yesterday) ? yesterday : addDays(yesterday, -1), -1)) ?? null,
    tvl: protocol.liveTvl,
  };

  const state: HyperliquidState = {
    updatedAt: now.toISOString(),
    measuredFrom: burns.measuredFrom,
    lastFillTime: burns.lastFillTime,
    coveredThrough: yesterday,
    gaps: burns.gaps,
    fundBalance,
    totalSupply: details.totalSupply,
    volumeSnapshots: snapshots,
  };

  // Validate everything before writing anything.
  FundBuysSchema.parse(burns.allBuys);
  BurnsDailySchema.parse(burnRowsOut);
  ProtocolDailySchema.parse(protocolRows);
  PriceDailySchema.parse(priceRows);
  MarketSchema.parse(market);
  HyperliquidStateSchema.parse(state);
  if (unlocks) UnlocksSchema.parse(unlocks);

  writeData(tokenId, "fund_buys.json", FundBuysSchema, burns.allBuys);
  writeData(tokenId, "burns_daily.json", BurnsDailySchema, burnRowsOut);
  writeData(tokenId, "protocol_daily.json", ProtocolDailySchema, protocolRows);
  writeData(tokenId, "chains_daily.json", ChainsDailySchema, []);
  writeData(tokenId, "price_daily.json", PriceDailySchema, priceRows);
  writeData(tokenId, "market.json", MarketSchema, market);
  writeData(tokenId, "hyperliquid_state.json", HyperliquidStateSchema, state);
  if (unlocks) writeData(tokenId, "unlocks.json", UnlocksSchema, unlocks);
  markUpdated(tokenId, ["market", "protocol", "burns"], now);

  console.log(
    JSON.stringify({
      measuredFrom: burns.measuredFrom,
      buys: burns.allBuys.length,
      dailyRows: burnRowsOut.length - 1,
      earlier: Math.round(earlier),
      fundBalance: Math.round(fundBalance),
      gasBurned: Math.round(config.maxSupply - details.totalSupply),
      price,
      circulating: Math.round(details.circulatingSupply),
      volumeSnapshots: snapshots.length,
      unlockMonths: unlocks?.history.length,
      lockedNow: unlocks ? Math.round(unlocks.lockedNow) : undefined,
    }),
  );
}

main().catch((e) => {
  console.error(e instanceof Error ? e.message : e);
  process.exit(1);
});
