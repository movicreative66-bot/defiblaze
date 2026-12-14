/**
 * Market and protocol data → data/<token>/market.json, protocol_daily.json, chains_daily.json,
 * price_daily.json. Sources: DefiLlama (free API) and CoinMarketCap Basic (optional, CMC_API_KEY).
 *
 * If a required source fails, nothing is overwritten: the previous files stay and the error is
 * recorded in meta.json (SPEC §1).
 *
 * Run: npm run fetch:market [-- <tokenId>]
 */
import { chainIdFromDefillama } from "../src/lib/chains";
import { addDays, toDay } from "../src/lib/dates";
import {
  ChainsDailySchema,
  CirculatingDailySchema,
  MarketSchema,
  PriceDailySchema,
  ProtocolDailySchema,
  type ChainDailyRow,
  type Market,
  type PriceDailyRow,
  type ProtocolDailyRow,
} from "../src/lib/schemas";
import { getToken } from "../src/tokens";
import { fetchCmcQuote, type CmcQuote } from "./lib/cmc";
import {
  fetchChainTvl,
  fetchChainVolume,
  fetchCurrentPrice,
  fetchFeesSeries,
  fetchPriceAt,
  fetchPriceHistory,
  fetchProtocol,
  fetchVolume,
} from "./lib/defillama";
import { optionalEnv } from "./lib/env";
import { readData, writeData } from "./lib/io";
import { markUpdated, recordError } from "./lib/meta";

async function main() {
  const tokenId = process.argv[2] ?? "uni";
  const token = getToken(tokenId);
  if (!token) throw new Error(`Unknown token ${tokenId}`);
  const now = new Date();
  const today = toDay(now);
  const { defillamaSlug, priceId, cmcId, priceFrom, buybacks: buybackSeries, defillamaChain, tokenVolume, aggregatorVolume, revenueSeries } = token.sources;

  let result;
  try {
    const [swapFees, protocolFees, volume, protocol, priceHistory, current, price24hAgo, buybacks] = await Promise.all([
      fetchFeesSeries(defillamaSlug, "dailyFees", today),
      fetchFeesSeries(defillamaSlug, revenueSeries ?? "dailyRevenue", today),
      tokenVolume
        ? Promise.resolve({ total: new Map<string, number>(), byChain: new Map<string, Map<string, number>>() })
        : defillamaChain
          ? fetchChainVolume(defillamaChain, today)
          : aggregatorVolume
            ? fetchVolume(aggregatorVolume, today, "aggregators")
            : fetchVolume(defillamaSlug, today),
      defillamaChain ? fetchChainTvl(defillamaChain, today) : fetchProtocol(defillamaSlug, today),
      fetchPriceHistory(priceId, priceFrom, today),
      fetchCurrentPrice(priceId),
      fetchPriceAt(priceId, new Date(now.getTime() - 86_400_000)),
      buybackSeries ? fetchFeesSeries(defillamaSlug, buybackSeries, today) : Promise.resolve(null),
    ]);
    result = { swapFees, protocolFees, volume, protocol, priceHistory, current, price24hAgo, buybacks };
  } catch (e) {
    recordError(tokenId, "market", e, now);
    throw e;
  }
  const { swapFees, protocolFees, volume, protocol, priceHistory, current, price24hAgo, buybacks } = result;

  // ---------- protocol_daily.json ----------
  const days = new Set<string>([...volume.total.keys(), ...swapFees.keys(), ...protocolFees.keys(), ...protocol.tvl.keys()]);
  const protocolRows: ProtocolDailyRow[] = [...days].sort().map((date) => ({
    date,
    volume: volume.total.get(date) ?? null,
    swapFees: swapFees.get(date) ?? null,
    protocolFees: protocolFees.get(date) ?? null,
    tvl: protocol.tvl.get(date) ?? null,
    ...(buybacks ? { buybacks: buybacks.get(date) ?? null } : {}),
  }));
  // DefiLlama fills the newest days of a buyback series with 0 until the adapter reports them
  // (JUP, Dec 2026: 0 from 12-09 while the Litterbox balance kept growing on-chain). A trailing
  // run of zeros on days that still had fees is "not reported yet", so it is stored as null.
  if (buybacks) {
    for (let i = protocolRows.length - 1; i >= 0; i--) {
      const r = protocolRows[i];
      if (r.buybacks === null || r.buybacks === undefined) continue;
      if (r.buybacks > 0 || !(r.protocolFees && r.protocolFees > 0)) break;
      r.buybacks = null;
    }
  }

  // ---------- chains_daily.json ----------
  const chainRows: ChainDailyRow[] = [];
  for (const date of [...volume.byChain.keys()].sort()) {
    const merged = new Map<string, number>();
    for (const [name, usd] of volume.byChain.get(date)!) {
      const id = chainIdFromDefillama(name);
      merged.set(id, (merged.get(id) ?? 0) + usd);
    }
    for (const [chain, v] of [...merged].sort(([a], [b]) => a.localeCompare(b))) chainRows.push({ date, chain, volume: v });
  }

  // ---------- price_daily.json ----------
  const priceRows: PriceDailyRow[] = [...priceHistory].sort(([a], [b]) => a.localeCompare(b)).map(([date, price]) => ({ date, price }));

  // ---------- market.json ----------
  const lastDay = addDays(today, -1);
  const prevDay = addDays(today, -2);
  const previousMarket = readData(tokenId, "market.json", MarketSchema);
  // DefiLlama closes a day some hours after UTC midnight: until then yesterday is missing, and
  // reading it as 0 showed "$0" cards. Use the newest closed day (yesterday, else the day before).
  const latest = (series: Map<string, number>) => {
    const day = series.has(lastDay) ? lastDay : prevDay;
    return { value: series.get(day) ?? 0, prev: series.get(addDays(day, -1)) ?? null };
  };

  let cmc: CmcQuote | null = null;
  const cmcKey = optionalEnv("CMC_API_KEY");
  if (cmcKey) {
    try {
      cmc = await fetchCmcQuote(cmcId, cmcKey);
    } catch (e) {
      recordError(tokenId, "market", new Error(`CoinMarketCap failed, used fallback: ${(e as Error).message}`), now);
    }
  }

  const price = current.price;
  const priceChange24hPct = price24hAgo ? ((price - price24hAgo) / price24hAgo) * 100 : null;
  let marketCap: number;
  let circulatingSupply: number;
  let marketCapMethod: Market["marketCapMethod"];
  if (cmc) {
    marketCap = cmc.marketCap;
    circulatingSupply = cmc.circulatingSupply;
    marketCapMethod = "cmc";
  } else if (protocol.mcap && protocol.mcap > 0) {
    marketCap = protocol.mcap;
    circulatingSupply = protocol.mcap / price;
    marketCapMethod = "defillama";
  } else if (previousMarket && previousMarket.marketCapMethod !== "price_x_supply" && previousMarket.circulatingSupply > 0) {
    circulatingSupply = previousMarket.circulatingSupply;
    marketCap = price * circulatingSupply;
    marketCapMethod = "price_x_supply";
  } else {
    const err = new Error("No source for market cap / circulating supply");
    recordError(tokenId, "market", err, now);
    throw err;
  }

  const market: Market = {
    asOf: now.toISOString(),
    price,
    priceChange24hPct,
    marketCap,
    // Circulating supply barely moves in 24h, so the market-cap change equals the price change.
    marketCapChange24hPct: priceChange24hPct,
    circulatingSupply,
    ...(cmc?.totalSupply ? { totalSupply: cmc.totalSupply } : {}),
    marketCapMethod,
    volume24h: tokenVolume ? (cmc?.volume24h ?? previousMarket?.volume24h ?? 0) : latest(volume.total).value,
    volume24hPrev: tokenVolume ? (cmc?.volume24hPrev ?? null) : latest(volume.total).prev,
    swapFees24h: latest(swapFees).value,
    swapFees24hPrev: latest(swapFees).prev,
    protocolFees24h: latest(protocolFees).value,
    protocolFees24hPrev: latest(protocolFees).prev,
    tvl: protocol.liveTvl,
  };

  // Validate everything before writing anything.
  ProtocolDailySchema.parse(protocolRows);
  ChainsDailySchema.parse(chainRows);
  PriceDailySchema.parse(priceRows);
  MarketSchema.parse(market);
  writeData(tokenId, "protocol_daily.json", ProtocolDailySchema, protocolRows);
  writeData(tokenId, "chains_daily.json", ChainsDailySchema, chainRows);
  writeData(tokenId, "price_daily.json", PriceDailySchema, priceRows);
  writeData(tokenId, "market.json", MarketSchema, market);
  // Daily circulating supply from CoinMarketCap, kept to measure unlocks (its history is paid).
  if (cmc) {
    const day = toDay(now);
    const prev = readData(tokenId, "circulating_daily.json", CirculatingDailySchema) ?? [];
    const rows = [...prev.filter((r) => r.date !== day), { date: day, circulating: cmc.circulatingSupply }].sort((a, b) =>
      a.date.localeCompare(b.date),
    );
    writeData(tokenId, "circulating_daily.json", CirculatingDailySchema, rows);
  }
  markUpdated(tokenId, ["market", "protocol"], now);

  console.log(
    JSON.stringify({
      lastDay,
      price: +price.toFixed(4),
      marketCap: Math.round(marketCap),
      marketCapMethod,
      circulatingSupply: Math.round(circulatingSupply),
      volume24h: Math.round(market.volume24h),
      swapFees24h: Math.round(market.swapFees24h),
      protocolFees24h: Math.round(market.protocolFees24h),
      protocolDays: protocolRows.length,
      chainRows: chainRows.length,
      priceDays: priceRows.length,
    }),
  );
}

main().catch((e) => {
  console.error(e instanceof Error ? e.message : e);
  process.exit(1);
});
