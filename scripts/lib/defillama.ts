/**
 * DefiLlama free API (no key). Endpoints and fields: docs/DATA_SOURCES.md.
 *
 * Daily series use the start of the UTC day as timestamp, and the last entry is the current,
 * still-open day: `closedDays` drops every entry on or after `today`.
 */
import { z } from "zod";
import { addDays, toDay } from "../../src/lib/dates";
import { fetchJson } from "./http";

const DAY_S = 86_400;

const Point = z.tuple([z.number(), z.number()]);
const SummarySchema = z.object({
  totalDataChart: z.array(Point),
  totalDataChartBreakdown: z.array(z.tuple([z.number(), z.record(z.string(), z.unknown())])).optional(),
});

/** Converts `[[unixDayStart, value], …]` to a map of closed UTC days. */
function closedDays(points: [number, number][], today: string): Map<string, number> {
  const out = new Map<string, number>();
  for (const [ts, value] of points) {
    const day = toDay(new Date(ts * 1000));
    if (day < today && Number.isFinite(value)) out.set(day, value);
  }
  return out;
}

export async function fetchFeesSeries(
  slug: string,
  dataType: "dailyFees" | "dailyRevenue" | "dailyHoldersRevenue",
  today: string,
) {
  const url = `https://api.llama.fi/summary/fees/${encodeURIComponent(slug)}?dataType=${dataType}`;
  const res = await fetchJson(url, SummarySchema, { label: `DefiLlama fees ${dataType}`, timeoutMs: 120_000 });
  return closedDays(res.totalDataChart, today);
}

/** Daily volume and per-chain volume (DefiLlama chain names, summed over protocol versions). */
export async function fetchVolume(slug: string, today: string, kind: "dexs" | "aggregators" = "dexs") {
  const url = `https://api.llama.fi/summary/${kind}/${encodeURIComponent(slug)}`;
  const res = await fetchJson(url, SummarySchema, { label: "DefiLlama dexs", timeoutMs: 120_000 });
  const total = closedDays(res.totalDataChart, today);
  const byChain = new Map<string, Map<string, number>>(); // day -> chain -> usd
  for (const [ts, chains] of res.totalDataChartBreakdown ?? []) {
    const day = toDay(new Date(ts * 1000));
    if (day >= today) continue;
    const row = new Map<string, number>();
    for (const [chain, versions] of Object.entries(chains)) {
      let sum = 0;
      if (typeof versions === "number") sum = versions;
      else if (versions && typeof versions === "object")
        for (const v of Object.values(versions)) if (typeof v === "number" && Number.isFinite(v)) sum += v;
      if (sum > 0) row.set(chain, sum);
    }
    byChain.set(day, row);
  }
  return { total, byChain };
}

/** DEX volume of a whole chain (sum of every DEX on it), per closed UTC day. */
export async function fetchChainVolume(chain: string, today: string) {
  const url = `https://api.llama.fi/overview/dexs/${encodeURIComponent(chain.toLowerCase())}?excludeTotalDataChartBreakdown=true`;
  const res = await fetchJson(url, SummarySchema, { label: "DefiLlama chain dexs", timeoutMs: 120_000 });
  return { total: closedDays(res.totalDataChart, today), byChain: new Map<string, Map<string, number>>() };
}

const ChainTvlSchema = z.array(z.object({ date: z.number(), tvl: z.number() }));

/** TVL of a whole chain per UTC day (same shape as fetchProtocol; no mcap). */
export async function fetchChainTvl(chain: string, today: string) {
  const url = `https://api.llama.fi/v2/historicalChainTvl/${encodeURIComponent(chain)}`;
  const res = await fetchJson(url, ChainTvlSchema, { label: "DefiLlama chain TVL", timeoutMs: 120_000 });
  const tvl = new Map<string, number>();
  for (const p of res) {
    const day = toDay(new Date(p.date * 1000));
    if (day < today) tvl.set(day, p.tvl);
  }
  const liveTvl = res.length ? res[res.length - 1].tvl : null;
  return { tvl, liveTvl, mcap: null as number | null };
}

const ProtocolSchema = z.object({
  tvl: z.array(z.object({ date: z.number(), totalLiquidityUSD: z.number() })),
  mcap: z.number().nullable().optional(),
});

/**
 * TVL per UTC day, labelled as DefiLlama labels it (one point per day at 00:00 UTC). The extra
 * intraday "live" point is returned separately as `liveTvl`.
 */
export async function fetchProtocol(slug: string, today: string) {
  const url = `https://api.llama.fi/protocol/${encodeURIComponent(slug)}`;
  const res = await fetchJson(url, ProtocolSchema, { label: "DefiLlama protocol", timeoutMs: 180_000 });
  const tvl = new Map<string, number>();
  for (const p of res.tvl) {
    if (p.date % DAY_S !== 0) continue; // skip the intraday live point
    const day = toDay(new Date(p.date * 1000));
    if (day < today) tvl.set(day, p.totalLiquidityUSD);
  }
  const liveTvl = res.tvl.length ? res.tvl[res.tvl.length - 1].totalLiquidityUSD : null;
  return { tvl, liveTvl, mcap: res.mcap ?? null };
}

const PriceChartSchema = z.object({
  coins: z.record(z.string(), z.object({ prices: z.array(z.object({ timestamp: z.number(), price: z.number() })) })),
});

/**
 * Daily close price: points come near 00:00 UTC; a point at ~00:00 of day D+1 is the close of
 * day D. The API returns at most 500 points per call, so it is paged.
 */
export async function fetchPriceHistory(priceId: string, fromDay: string, today: string) {
  const out = new Map<string, number>();
  let start = Math.floor(Date.parse(`${addDays(fromDay, 1)}T00:00:00Z`) / 1000);
  const end = Math.floor(Date.parse(`${today}T00:00:00Z`) / 1000);
  while (start <= end) {
    const url = `https://coins.llama.fi/chart/${encodeURIComponent(priceId)}?start=${start}&span=500&period=1d`;
    const res = await fetchJson(url, PriceChartSchema, { label: "DefiLlama price chart", timeoutMs: 90_000 });
    const prices = res.coins[priceId]?.prices ?? [];
    if (!prices.length) break;
    for (const p of prices) {
      const midnight = Math.round(p.timestamp / DAY_S) * DAY_S;
      const day = addDays(toDay(new Date(midnight * 1000)), -1);
      if (day < today && p.price > 0) out.set(day, p.price);
    }
    // A page can have fewer than 500 points when there are gaps: keep paging until `end`.
    const next = Math.round(prices[prices.length - 1].timestamp / DAY_S) * DAY_S + DAY_S;
    if (next <= start) break;
    start = next;
  }
  return out;
}

const CurrentPriceSchema = z.object({
  coins: z.record(z.string(), z.object({ price: z.number(), timestamp: z.number() })),
});

export async function fetchCurrentPrice(priceId: string) {
  const url = `https://coins.llama.fi/prices/current/${encodeURIComponent(priceId)}`;
  const res = await fetchJson(url, CurrentPriceSchema, { label: "DefiLlama current price" });
  const coin = res.coins[priceId];
  if (!coin) throw new Error(`DefiLlama current price: no data for ${priceId}`);
  return { price: coin.price, at: new Date(coin.timestamp * 1000) };
}

/** Price 24h before now (for the 24h change), from the historical endpoint. */
export async function fetchPriceAt(priceId: string, at: Date) {
  const ts = Math.floor(at.getTime() / 1000);
  const url = `https://coins.llama.fi/prices/historical/${ts}/${encodeURIComponent(priceId)}`;
  const res = await fetchJson(url, CurrentPriceSchema, { label: "DefiLlama historical price" });
  return res.coins[priceId]?.price ?? null;
}
