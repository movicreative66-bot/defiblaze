/**
 * Build-time data loader. Runs only in Server Components during `next build`
 * (the site is a static export), so reading from disk is fine.
 * Every file is validated with zod: a malformed data file fails the build instead of
 * publishing wrong numbers.
 */
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import type { z } from "zod";
import {
  CirculatingDailySchema,
  TrustDailySchema,
  BurnsDailySchema,
  ChainsDailySchema,
  EthDailySchema,
  EthStateSchema,
  BnbStateSchema,
  BurnSourcesSchema,
  JupStateSchema,
  AsterStateSchema,
  SkyStateSchema,
  SyrupStateSchema,
  KpisSchema,
  MarketSchema,
  MetaSchema,
  PriceDailySchema,
  ProtocolDailySchema,
  UnlocksSchema,
} from "./schemas";
import { CryptoOpportunitiesSchema, OpportunityHistorySchema, StockOpportunitiesSchema } from "./opportunities";

function readJson<T extends z.ZodType>(tokenId: string, file: string, schema: T): z.infer<T> {
  const full = path.join(process.cwd(), "data", tokenId, file);
  const raw: unknown = JSON.parse(readFileSync(full, "utf8"));
  const parsed = schema.safeParse(raw);
  if (!parsed.success) {
    throw new Error(`Invalid data file data/${tokenId}/${file}: ${parsed.error.message}`);
  }
  return parsed.data;
}

/** Market snapshot of one token (price strip in the header). */
export function loadMarket(tokenId: string): z.infer<typeof MarketSchema> | null {
  return existsSync(path.join(process.cwd(), "data", tokenId, "market.json")) ? readJson(tokenId, "market.json", MarketSchema) : null;
}

const cache = new Map<string, TokenData>();

export function loadTokenData(tokenId: string) {
  const hit = cache.get(tokenId);
  if (hit) return hit;
  const data = {
    meta: readJson(tokenId, "meta.json", MetaSchema),
    market: readJson(tokenId, "market.json", MarketSchema),
    kpis: readJson(tokenId, "kpis.json", KpisSchema),
    burns: readJson(tokenId, "burns_daily.json", BurnsDailySchema),
    protocol: readJson(tokenId, "protocol_daily.json", ProtocolDailySchema),
    chains: readJson(tokenId, "chains_daily.json", ChainsDailySchema),
    prices: readJson(tokenId, "price_daily.json", PriceDailySchema),
    // Only tokens with an unlock calendar have this file.
    unlocks: existsSync(path.join(process.cwd(), "data", tokenId, "unlocks.json"))
      ? readJson(tokenId, "unlocks.json", UnlocksSchema)
      : null,
    // Ethereum only: issuance vs burn per day and the network fee.
    ethDaily: existsSync(path.join(process.cwd(), "data", tokenId, "eth_daily.json"))
      ? readJson(tokenId, "eth_daily.json", EthDailySchema)
      : null,
    ethState: existsSync(path.join(process.cwd(), "data", tokenId, "eth_state.json"))
      ? readJson(tokenId, "eth_state.json", EthStateSchema)
      : null,
    // Mint/burn tokens (CAKE): minted vs burned per day, same shape as eth_daily.json.
    burnSources: existsSync(path.join(process.cwd(), "data", tokenId, "burn_sources.json"))
      ? readJson(tokenId, "burn_sources.json", BurnSourcesSchema)
      : null,
    // Buyback-trust tokens (JUP): daily readings of supply, trust balance and circulating supply.
    jupState: existsSync(path.join(process.cwd(), "data", tokenId, "jup_state.json"))
      ? readJson(tokenId, "jup_state.json", JupStateSchema)
      : null,
    asterState: existsSync(path.join(process.cwd(), "data", tokenId, "aster_state.json"))
      ? readJson(tokenId, "aster_state.json", AsterStateSchema)
      : null,
    skyState: existsSync(path.join(process.cwd(), "data", tokenId, "sky_state.json"))
      ? readJson(tokenId, "sky_state.json", SkyStateSchema)
      : null,
    syrupState: existsSync(path.join(process.cwd(), "data", tokenId, "syrup_state.json"))
      ? readJson(tokenId, "syrup_state.json", SyrupStateSchema)
      : null,
    supplyDaily: existsSync(path.join(process.cwd(), "data", tokenId, "supply_daily.json"))
      ? readJson(tokenId, "supply_daily.json", EthDailySchema)
      : null,
    circulatingDaily: existsSync(path.join(process.cwd(), "data", tokenId, "circulating_daily.json"))
      ? readJson(tokenId, "circulating_daily.json", CirculatingDailySchema)
      : null,
    // Buyback-trust tokens (JUP): the trust's balance at the end of each day with a transaction.
    trustDaily: existsSync(path.join(process.cwd(), "data", tokenId, "trust_daily.json"))
      ? readJson(tokenId, "trust_daily.json", TrustDailySchema)
      : null,
    // BNB only: burn address balances and Auto-Burns.
    bnbState: existsSync(path.join(process.cwd(), "data", tokenId, "bnb_state.json"))
      ? readJson(tokenId, "bnb_state.json", BnbStateSchema)
      : null,
  };
  cache.set(tokenId, data);
  return data;
}

export type TokenData = {
  meta: z.infer<typeof MetaSchema>;
  market: z.infer<typeof MarketSchema>;
  kpis: z.infer<typeof KpisSchema>;
  burns: z.infer<typeof BurnsDailySchema>;
  protocol: z.infer<typeof ProtocolDailySchema>;
  chains: z.infer<typeof ChainsDailySchema>;
  prices: z.infer<typeof PriceDailySchema>;
  unlocks: z.infer<typeof UnlocksSchema> | null;
  ethDaily: z.infer<typeof EthDailySchema> | null;
  ethState: z.infer<typeof EthStateSchema> | null;
  bnbState: z.infer<typeof BnbStateSchema> | null;
  supplyDaily: z.infer<typeof EthDailySchema> | null;
  burnSources: z.infer<typeof BurnSourcesSchema> | null;
  jupState: z.infer<typeof JupStateSchema> | null;
  asterState: z.infer<typeof AsterStateSchema> | null;
  skyState: z.infer<typeof SkyStateSchema> | null;
  syrupState: z.infer<typeof SyrupStateSchema> | null;
  circulatingDaily: z.infer<typeof CirculatingDailySchema> | null;
  trustDaily: z.infer<typeof TrustDailySchema> | null;
};

/** Crypto opportunities indicator (data/opportunities), or null before the first run. */
export function loadCryptoOpportunities() {
  const dir = path.join(process.cwd(), "data", "opportunities");
  const file = path.join(dir, "crypto.json");
  if (!existsSync(file)) return null;
  const parse = <T extends z.ZodType>(name: string, schema: T): z.infer<T> => {
    const parsed = schema.safeParse(JSON.parse(readFileSync(path.join(dir, name), "utf8")));
    if (!parsed.success) throw new Error(`Invalid data file data/opportunities/${name}: ${parsed.error.message}`);
    return parsed.data;
  };
  const history = existsSync(path.join(dir, "crypto_history.json")) ? parse("crypto_history.json", OpportunityHistorySchema) : [];
  return { data: parse("crypto.json", CryptoOpportunitiesSchema), history };
}

/** Stock opportunities indicator (data/opportunities/stocks.json), or null before the first run. */
export function loadStockOpportunities() {
  const dir = path.join(process.cwd(), "data", "opportunities");
  const file = path.join(dir, "stocks.json");
  if (!existsSync(file)) return null;
  const parse = <T extends z.ZodType>(name: string, schema: T): z.infer<T> => {
    const parsed = schema.safeParse(JSON.parse(readFileSync(path.join(dir, name), "utf8")));
    if (!parsed.success) throw new Error(`Invalid data file data/opportunities/${name}: ${parsed.error.message}`);
    return parsed.data;
  };
  const history = existsSync(path.join(dir, "stocks_history.json")) ? parse("stocks_history.json", OpportunityHistorySchema) : [];
  return { data: parse("stocks.json", StockOpportunitiesSchema), history };
}
