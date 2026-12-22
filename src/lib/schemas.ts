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
  /** Total supply from CoinMarketCap, when it was the source (used for BNB's total burned). */
  totalSupply: NonNegative.nullable().optional(),
  /**
   * How marketCap was obtained: CoinMarketCap; DefiLlama's protocol `mcap` (circulating supply =
   * mcap ÷ price); or price × the last known circulating supply.
   */
  marketCapMethod: z.enum(["cmc", "defillama", "price_x_supply", "official_supply"]),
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
  /** USD spent buying the token back that day, for tokens configured with a buyback series. */
  buybacks: NonNegative.nullable().optional(),
});
export const ProtocolDailySchema = z.array(ProtocolDailyRowSchema);
export type ProtocolDailyRow = z.infer<typeof ProtocolDailyRowSchema>;

// ---------- sol_state.json (SOL) ----------
export const SolStateSchema = z.object({
  updatedAt: IsoDateTime,
  /** Last UTC day with both issuance and burn. */
  coveredThrough: IsoDate.nullable(),
  /** getInflationGovernor: yearly rates (0.08 = 8%). */
  governor: z.object({ initial: NonNegative, terminal: NonNegative, taper: NonNegative }),
  /** One RPC reading per UTC day (first run of the day): inflation rate and supply in SOL. */
  snapshots: z.record(
    IsoDate,
    z.object({ at: IsoDateTime, epoch: z.number().int().nonnegative(), rate: NonNegative, totalSupply: NonNegative, circulatingSupply: NonNegative }),
  ),
});
export type SolState = z.infer<typeof SolStateSchema>;

// ---------- jup_state.json (JUP) ----------
export const JupStateSchema = z.object({
  updatedAt: IsoDateTime,
  /** First UTC day with a reading. */
  measuredFrom: IsoDate,
  /** Last UTC day closed by the next day's reading. */
  coveredThrough: IsoDate.nullable(),
  /** One reading per UTC day (first run of the day), in tokens. */
  snapshots: z.record(IsoDate, z.object({ at: IsoDateTime, supply: NonNegative, trust: NonNegative, circulating: NonNegative.nullable() })),
});
export type JupState = z.infer<typeof JupStateSchema>;

// ---------- aster_state.json (ASTER) ----------
export const AsterStateSchema = z.object({
  updatedAt: IsoDateTime,
  /** First UTC day with a burn transfer (the scan covers the token's whole history). */
  measuredFrom: IsoDate,
  /** Last closed UTC day the burn scan covers. */
  coveredThrough: IsoDate,
  burnedTotal: NonNegative,
  lastBurn: z.object({ date: IsoDate, amount: NonNegative, txHash: z.string() }).nullable(),
  /** CoinMarketCap circulating supply, one reading per UTC day (first run of the day). */
  circulating: z.record(IsoDate, z.object({ at: IsoDateTime, supply: NonNegative })),
});
export type AsterState = z.infer<typeof AsterStateSchema>;

// ---------- sky_state.json (SKY) ----------
export const SkyStateSchema = z.object({
  updatedAt: IsoDateTime,
  /** First UTC day with a buyback. */
  measuredFrom: IsoDate,
  /** Last closed UTC day covered by the scan. */
  coveredThrough: IsoDate,
  /** Last block read; the next run continues after it. */
  scannedBlock: z.number().int().nonnegative(),
  totalSupply: NonNegative,
  /** Treasury (flapper receiver) balance at `scannedBlock`. */
  treasury: NonNegative,
  /** Tokens bought back per UTC day (pair → treasury). */
  bought: z.record(IsoDate, NonNegative),
  /** Tokens burned by the treasury per UTC day (treasury → 0x0). */
  burned: z.record(IsoDate, NonNegative),
  circulating: z.record(IsoDate, z.object({ at: IsoDateTime, supply: NonNegative })),
});
export type SkyState = z.infer<typeof SkyStateSchema>;

// ---------- syrup_state.json (SYRUP) ----------
export const MonthlyBuybackRowSchema = z.object({
  /** YYYY-MM */
  month: z.string().regex(/^\d{4}-\d{2}$/),
  usd: NonNegative,
  tokens: NonNegative,
  avgPrice: NonNegative,
});
export type MonthlyBuybackRow = z.infer<typeof MonthlyBuybackRowSchema>;

export const SyrupStateSchema = z.object({
  updatedAt: IsoDateTime,
  /** Last block read; the next run continues after it. */
  scannedBlock: z.number().int().nonnegative(),
  totalSupply: NonNegative,
  /** Tokens minted per UTC day after genesis, net of burns the same day. */
  minted: z.record(IsoDate, z.number()),
  /** Tokens burned per UTC day (any holder → 0x0), after genesis. */
  burned: z.record(IsoDate, NonNegative),
  /** Official buybacks by month, newest first, as published. */
  buybacks: z.array(MonthlyBuybackRowSchema),
  /** When the official table was last read. */
  buybacksReadAt: IsoDateTime.nullable(),
  /** "Held by Maple" (DAO + SSF) on the official page, if shown. */
  heldByProtocol: NonNegative.nullable(),
});
export type SyrupState = z.infer<typeof SyrupStateSchema>;

// ---------- burn_sources.json (CAKE) ----------
const SourceSplit = z.object({ unused: NonNegative, minted: NonNegative, other: NonNegative });
export const BurnSourcesSchema = z.object({
  updatedAt: IsoDateTime,
  /** Last block read; the next run continues after it. */
  scannedThrough: z.number().int().nonnegative(),
  /** What the burn wallet received since its last burn, by source (not burned yet). */
  pending: SourceSplit,
  /** Each transfer from the burn wallet to the burn address, split by where its tokens came from. */
  burns: z.array(SourceSplit.extend({ date: IsoDate, txHash: z.string(), amount: NonNegative })),
});
export type BurnSources = z.infer<typeof BurnSourcesSchema>;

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

// ---------- circulating_daily.json ----------
/**
 * CoinMarketCap circulating supply, one reading per UTC day (the last run of the day wins). Its
 * history is paid, so it starts when the site began saving it (2026-12-14); used to measure unlocks.
 */
export const CirculatingDailySchema = z.array(z.object({ date: IsoDate, circulating: NonNegative }));

// ---------- trust_daily.json ----------
/** JUP held by a buyback trust (Litterbox) at the end of each UTC day with a transaction, read on Solana. */
export const TrustDailySchema = z.array(z.object({ date: IsoDate, trust: NonNegative }));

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
    /**
     * First UTC day with daily burn data, when it is later than Jan 1 of `asOfDay`'s year: the
     * year-to-date card then sums from this day, and the projection averages only measured days.
     */
    measuredFrom: IsoDate.nullable().optional(),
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

// ---------- Hyperliquid (scripts/fetch-hyperliquid.ts) ----------
const Decimal = z.string().regex(/^\d+(\.\d+)?$/);

/** Assistance Fund buy of the token, one per order and timestamp (fills aggregated by time). */
export const FundBuySchema = z.object({
  /** `<time>:<oid>`: unique, used to deduplicate. */
  id: z.string(),
  time: z.number().int().nonnegative(),
  date: IsoDate,
  /** Tokens received (size minus any fee paid in the token), as a decimal string. */
  amount: Decimal,
});
export const FundBuysSchema = z.array(FundBuySchema);
export type FundBuy = z.infer<typeof FundBuySchema>;

export const HyperliquidStateSchema = z.object({
  updatedAt: IsoDateTime,
  /** First UTC day whose fund buys are complete in fund_buys.json. */
  measuredFrom: IsoDate,
  /** Time (ms) of the last fill read; the next run continues after it. */
  lastFillTime: z.number().int().nonnegative(),
  /** Last UTC day fully covered by the fill reads. */
  coveredThrough: IsoDate,
  /** Spans the API no longer served when a run resumed (those days have no daily burn row). */
  gaps: z.array(z.object({ from: IsoDateTime, to: IsoDateTime })),
  /** Fund balance and supply on the last run, for the "accumulated earlier" part of the total. */
  fundBalance: NonNegative,
  totalSupply: NonNegative,
  /**
   * Official rolling 24h volume read by the first run of each UTC day (between 00:00 and 03:00):
   * stored as the volume of the previous day.
   */
  volumeSnapshots: z.array(z.object({ day: IsoDate, at: IsoDateTime, perp: NonNegative, spot: NonNegative })),
});
export type HyperliquidState = z.infer<typeof HyperliquidStateSchema>;

// ---------- unlocks.json ----------
export const UnlocksSchema = z.object({
  asOf: IsoDateTime,
  wallet: Hex,
  genesisAmount: NonNegative,
  /** Still locked: staked plus spot balance of the wallet. */
  lockedNow: NonNegative,
  /** Every unlock seen so far, one per month (sum of the wallet's outgoing transfers). */
  history: z.array(
    z.object({
      month: z.string().regex(/^\d{4}-\d{2}$/),
      /** Day of the first transfer of the month. */
      date: IsoDate,
      amount: NonNegative,
      transfers: z.number().int().positive(),
      recipients: z.number().int().positive(),
    }),
  ),
  /** Upcoming months, estimated from the measured pattern; never official figures. */
  upcoming: z.array(
    z.object({
      month: z.string().regex(/^\d{4}-\d{2}$/),
      estimatedDate: IsoDate,
      /** Range and median of the last measured months, or null without enough history. */
      low: NonNegative.nullable(),
      median: NonNegative.nullable(),
      high: NonNegative.nullable(),
    }),
  ),
  /** How many measured months the estimate uses. */
  basisMonths: z.number().int().nonnegative(),
});
export type Unlocks = z.infer<typeof UnlocksSchema>;

// ---------- solana_burns.json / solana_state.json (SPL burns by fixed burner wallets) ----------
const Base58 = z.string().regex(/^[1-9A-HJ-NP-Za-km-z]{32,44}$/);

/** One burn instruction of the token by a configured burner. */
export const SolanaBurnSchema = z.object({
  /** `<signature>:<instruction index>`: unique, used to deduplicate. */
  id: z.string(),
  time: z.number().int().nonnegative(),
  date: IsoDate,
  burner: Base58,
  /** Tokens burned, as a decimal string. */
  amount: Decimal,
});
export const SolanaBurnsSchema = z.array(SolanaBurnSchema);
export type SolanaBurn = z.infer<typeof SolanaBurnSchema>;

export const SolanaStateSchema = z.object({
  updatedAt: IsoDateTime,
  /**
   * Loading older days (SOLANA_BACKFILL_FROM), newest first. Per burner token account: the oldest
   * transaction read so far (`before`) and whether it reached `from`. Once every account is done,
   * `measuredFrom` becomes `from`.
   */
  backfill: z
    .object({
      from: IsoDate,
      accounts: z.record(Base58, z.object({ before: z.string().nullable(), done: z.boolean() })),
    })
    .optional(),
  /** First UTC day whose burns are complete in solana_burns.json. */
  measuredFrom: IsoDate,
  /** Last UTC day every burner account has been read through. */
  coveredThrough: IsoDate.nullable(),
  /** Per burner token account: last transaction read and the time the account is read through. */
  cursors: z.record(
    Base58,
    z.object({
      lastSignature: z.string().nullable(),
      /** Every transaction of the account up to this time (ms) has been read. */
      scannedThrough: z.number().int().nonnegative(),
    }),
  ),
  /** Supply when every account was fully read, and everything burned before the daily rows. */
  supply: NonNegative.nullable(),
  earlier: NonNegative.nullable(),
});
export type SolanaState = z.infer<typeof SolanaStateSchema>;

// ---------- Ethereum (EIP-1559 burn + issuance) ----------
/** One UTC day of Ethereum supply flows. */
export const EthDayRowSchema = z.object({
  date: IsoDate,
  /** ETH burned (base fees + blob fees). */
  burned: NonNegative.nullable(),
  /** `exact`: summed block by block on-chain; `estimated`: DefiLlama USD burned ÷ that day's price. */
  burnMethod: z.enum(["exact", "estimated"]).nullable(),
  /** ETH issued to validators (estimated with the protocol's reward formula, see scripts/lib/eth.ts). */
  issuance: NonNegative.nullable(),
  /** Base fee deciles of the day's blocks (p10…p90, gwei); exact days only. */
  baseFeeDeciles: z.array(NonNegative).length(9).nullable(),
});
export const EthDailySchema = z.array(EthDayRowSchema);
export type EthDayRow = z.infer<typeof EthDayRowSchema>;

export const EthStateSchema = z.object({
  updatedAt: IsoDateTime,
  /** First UTC day whose burn is exact (block by block). */
  measuredFrom: IsoDate,
  /** Last UTC day with an exact burn. */
  coveredThrough: IsoDate.nullable(),
  /** First block of recent UTC days (search cache). */
  dayStarts: z.record(IsoDate, z.number().int().nonnegative()),
  /** Network fee at the last run (the "gas thermometer"). */
  gasNow: z
    .object({
      block: z.number().int().nonnegative(),
      time: IsoDateTime,
      baseFeeGwei: NonNegative,
      tipGwei: NonNegative,
    })
    .nullable(),
});
export type EthState = z.infer<typeof EthStateSchema>;

/**
 * BNB: balance of the BNB Chain burn address at the start of each UTC day, the Auto-Burns found
 * in it and the total burned (200M − total supply). Written by scripts/fetch-bnb.ts.
 */
export const BnbStateSchema = z.object({
  updatedAt: IsoDateTime,
  /** First UTC day with a daily row. */
  measuredFrom: IsoDate,
  /** Last UTC day with a daily row. */
  coveredThrough: IsoDate.nullable(),
  /** First block of each UTC day and the burn address balance (BNB, decimal string) there. */
  days: z.record(IsoDate, z.object({ block: z.number().int().nonnegative(), balance: z.string() })),
  /** Auto-Burns: the single block where the burn address jumped by ≥ the threshold. */
  autoBurns: z.array(
    z.object({
      date: IsoDate,
      block: z.number().int().nonnegative(),
      amount: NonNegative,
      txHash: z.string().nullable(),
    }),
  ),
  /** Total supply used for "total burned" (CoinMarketCap) and the burn address balance now. */
  totalSupply: NonNegative.nullable(),
  burnAddressBalance: NonNegative.nullable(),
});
export type BnbState = z.infer<typeof BnbStateSchema>;