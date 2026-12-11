/**
 * Data contracts for data/<token>/*.json (SPEC §11).
 * Used by the scripts (before writing) and by the site (when reading at build time).
 */
import { z } from "zod";

export const IsoDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Expected YYYY-MM-DD");
export const IsoDateTime = z.iso.datetime();

const NonNegative = z.number().finite().nonnegative();

export const SourceKey = z.enum(["market", "protocol", "burns"]);
export type SourceKey = z.infer<typeof SourceKey>;

// ---------- meta.json ----------
export const MetaSchema = z.object({
  token: z.string(),
  /** `true` only for Phase 1 test data. Production data must never set it. */
  mock: z.boolean(),
  updatedAt: z.object({
    market: IsoDateTime.nullable(),
    protocol: IsoDateTime.nullable(),
    burns: IsoDateTime.nullable(),
  }),
  errors: z.array(
    z.object({
      source: SourceKey,
      at: IsoDateTime,
      message: z.string(),
    }),
  ),
});
export type Meta = z.infer<typeof MetaSchema>;

// ---------- market.json (latest snapshot) ----------
export const MarketSchema = z.object({
  asOf: IsoDateTime,
  price: NonNegative,
  priceChange24hPct: z.number().finite().nullable(),
  marketCap: NonNegative,
  marketCapChange24hPct: z.number().finite().nullable(),
  circulatingSupply: NonNegative,
  /**
   * How marketCap was obtained: CoinMarketCap; DefiLlama's protocol `mcap` (circulating supply =
   * mcap ÷ price); or price × the last known circulating supply.
   */
  marketCapMethod: z.enum(["cmc", "defillama", "price_x_supply"]),
  volume24h: NonNegative,
  volume24hPrev: NonNegative.nullable(),
  swapFees24h: NonNegative,
  swapFees24hPrev: NonNegative.nullable(),
  protocolFees24h: NonNegative,
  protocolFees24hPrev: NonNegative.nullable(),
  tvl: NonNegative.nullable(),
});
export type Market = z.infer<typeof MarketSchema>;

// ---------- burns_daily.json ----------
export const BurnType = z.enum(["programmatic", "one_time"]);
export type BurnType = z.infer<typeof BurnType>;

/**
 * One row per (date, chain, type). A day with no recorded burn on a chain has no row
 * (or `amount: null`); it is never stored as 0 (SPEC §3.6).
 */
export const BurnRowSchema = z.object({
  date: IsoDate,
  chain: z.string(),
  amount: NonNegative.nullable(),
  type: BurnType,
});
export const BurnsDailySchema = z.array(BurnRowSchema);
export type BurnRow = z.infer<typeof BurnRowSchema>;

// ---------- burn_events.json (indexer output, source of burns_daily.json) ----------
const Hex = z.string().regex(/^0x[0-9a-fA-F]*$/);

/** One burn transfer seen on the burn network, already attributed to a source chain. */
export const BurnEventSchema = z.object({
  /** `<txHash>:<logIndex>`: unique, used to deduplicate. */
  id: z.string(),
  block: z.number().int().nonnegative(),
  date: IsoDate,
  chain: z.string(),
  type: BurnType,
  /** Raw token amount (wei) as a decimal string, so nothing is lost to floating point. */
  amountRaw: z.string().regex(/^\d+$/),
});
export const BurnEventsSchema = z.array(BurnEventSchema);
export type BurnEvent = z.infer<typeof BurnEventSchema>;

// ---------- indexer_state.json ----------
export const IndexerStateSchema = z.object({
  network: z.string(),
  /** Last block fully processed (inclusive). Next run starts at lastBlock + 1. */
  lastBlock: z.number().int().nonnegative(),
  lastBlockTimestamp: IsoDateTime,
  updatedAt: IsoDateTime,
  /** Source used by the last run (primary or fallback). */
  lastSource: z.string(),
  /** Burns that matched no attribution rule. Not counted; kept for review. */
  unattributed: z.array(
    z.object({ id: z.string(), block: z.number().int(), date: IsoDate, from: Hex, amountRaw: z.string() }),
  ),
});
export type IndexerState = z.infer<typeof IndexerStateSchema>;

// ---------- protocol_daily.json ----------
export const ProtocolDailyRowSchema = z.object({
  date: IsoDate,
  volume: NonNegative.nullable(),
  swapFees: NonNegative.nullable(),
  protocolFees: NonNegative.nullable(),
  tvl: NonNegative.nullable(),
});
export const ProtocolDailySchema = z.array(ProtocolDailyRowSchema);
export type ProtocolDailyRow = z.infer<typeof ProtocolDailyRowSchema>;

// ---------- chains_daily.json ----------
export const ChainDailyRowSchema = z.object({
  date: IsoDate,
  chain: z.string(),
  volume: NonNegative,
});
export const ChainsDailySchema = z.array(ChainDailyRowSchema);
export type ChainDailyRow = z.infer<typeof ChainDailyRowSchema>;

// ---------- price_daily.json ----------
export const PriceDailyRowSchema = z.object({
  date: IsoDate,
  price: NonNegative,
});
export const PriceDailySchema = z.array(PriceDailyRowSchema);
export type PriceDailyRow = z.infer<typeof PriceDailyRowSchema>;

// ---------- kpis.json ----------
export const ChangePeriod = z.enum(["1d", "24h", "30d"]);
export type ChangePeriod = z.infer<typeof ChangePeriod>;

export const ChangeSchema = z.object({
  /** Relative change in percent (12.3 = +12.3 %). `null` when there is no prior value. */
  pct: z.number().finite().nullable(),
  period: ChangePeriod,
});
export type Change = z.infer<typeof ChangeSchema>;

export const KpisSchema = z.object({
  generatedAt: IsoDateTime,
  /** Last full UTC day used for the burn cards. */
  asOfDay: IsoDate,
  burn: z.object({
    lastDay: z.object({
      date: IsoDate,
      amount: NonNegative,
      usd: NonNegative.nullable(),
      change: ChangeSchema,
    }),
    ytd: z.object({
      year: z.number().int(),
      amount: NonNegative,
      usd: NonNegative.nullable(),
    }),
    total: z.object({
      amount: NonNegative,
      programmatic: NonNegative,
      oneTime: NonNegative,
      usd: NonNegative.nullable(),
    }),
    projection: z.object({
      windowDays: z.number().int().positive(),
      amount: NonNegative,
      usd: NonNegative.nullable(),
      pctOfCirculating: z.number().finite().nullable(),
      change: ChangeSchema,
    }),
  }),
  market: z.object({
    price: z.object({ value: NonNegative, change: ChangeSchema }),
    volume24h: z.object({ value: NonNegative, change: ChangeSchema }),
    swapFees24h: z.object({ value: NonNegative, change: ChangeSchema }),
    protocolFees24h: z.object({ value: NonNegative, change: ChangeSchema }),
    marketCap: z.object({ value: NonNegative, change: ChangeSchema }),
    circulatingSupply: NonNegative,
  }),
  coverage30d: z.object({
    /** Ratio 0–1. */
    value: z.number().finite().nullable(),
    change: ChangeSchema,
  }),
});
export type Kpis = z.infer<typeof KpisSchema>;
