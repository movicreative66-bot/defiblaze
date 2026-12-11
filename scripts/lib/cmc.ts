/**
 * CoinMarketCap API, Basic plan (CMC_API_KEY). Endpoint: Quotes Latest,
 * https://pro-api.coinmarketcap.com/v3/cryptocurrency/quotes/latest?id=<cmcId>, header
 * X-CMC_PRO_API_KEY. Field names per the CMC API reference and a real call (docs/DATA_SOURCES.md).
 * One call every 2 h is ~360 calls/month, far below the Basic plan's 15,000 credits/month.
 * Attribution required by the CMC terms: "Data provided by CoinMarketCap.com" (footer).
 */
import { z } from "zod";
import { fetchJson } from "./http";

// v3 shape, checked with a real call on 2026-12-11: `data` is an array of coins and each coin's
// `quote` is an array of currencies identified by `symbol`.
const QuoteSchema = z.object({
  id: z.number(),
  circulating_supply: z.number().nullable(),
  total_supply: z.number().nullable().optional(),
  quote: z.array(
    z.object({
      symbol: z.string(),
      price: z.number(),
      market_cap: z.number().nullable(),
      volume_24h: z.number().nullable().optional(),
      volume_change_24h: z.number().nullable().optional(),
      percent_change_24h: z.number().nullable(),
      last_updated: z.string(),
    }),
  ),
});

const ResponseSchema = z.object({ data: z.array(QuoteSchema) });

export interface CmcQuote {
  price: number;
  marketCap: number;
  circulatingSupply: number;
  /** All coins in existence (BNB: 200M minus everything burned). */
  totalSupply: number | null;
  priceChange24hPct: number | null;
  /** Trading volume of the token over the last 24 h (all markets) and the 24 h before it. */
  volume24h: number | null;
  volume24hPrev: number | null;
  lastUpdated: string;
}

export async function fetchCmcQuote(cmcId: number, apiKey: string): Promise<CmcQuote> {
  const url = `https://pro-api.coinmarketcap.com/v3/cryptocurrency/quotes/latest?id=${cmcId}`;
  const res = await fetchJson(url, ResponseSchema, {
    label: "CoinMarketCap quotes/latest",
    headers: { "X-CMC_PRO_API_KEY": apiKey, Accept: "application/json" },
    retries: 2,
  });
  const q = res.data.find((e) => e.id === cmcId);
  if (!q) throw new Error(`CoinMarketCap: id ${cmcId} not in response`);
  const usd = q.quote.find((c) => c.symbol === "USD");
  if (!usd) throw new Error("CoinMarketCap: no USD quote");
  if (!usd.market_cap || !q.circulating_supply) throw new Error("CoinMarketCap: missing market cap or supply");
  return {
    price: usd.price,
    marketCap: usd.market_cap,
    circulatingSupply: q.circulating_supply,
    totalSupply: q.total_supply ?? null,
    priceChange24hPct: usd.percent_change_24h,
    volume24h: usd.volume_24h ?? null,
    volume24hPrev:
      usd.volume_24h != null && usd.volume_change_24h != null && usd.volume_change_24h > -100
        ? usd.volume_24h / (1 + usd.volume_change_24h / 100)
        : null,
    lastUpdated: usd.last_updated,
  };
}
