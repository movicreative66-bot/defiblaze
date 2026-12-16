/**
 * Whale tracking: data contract (shared by scripts/fetch-whales-*.ts, scripts/fetch-exchange-wallets.ts and the
 * site) plus the pure classification rules. Sources and limits: docs/DATA_SOURCES.md ("Seguimiento de ballenas").
 */
import { z } from "zod";
import { IsoDate, IsoDateTime } from "./schemas";

export const WHALE_CHAINS = ["eth", "bsc", "sol", "btc", "hype", "xlm"] as const;
export type WhaleChain = (typeof WHALE_CHAINS)[number];

/** A move is stored when it is worth at least this much (USD, price at the time of the run). */
export const MIN_MOVE_USD = 1_000_000;
/** Moves older than this are dropped from the moves file. */
export const MOVES_KEEP_DAYS = 7;
/** Wallets not seen in a move for this long are dropped from the wallets file. */
export const WALLETS_KEEP_DAYS = 30;

/** Wallet categories by the value of the assets the site tracks (not the wallet's whole portfolio). */
export const TIERS = [
  { id: "institutional", min: 100_000_000 },
  { id: "megaWhale", min: 10_000_000 },
  { id: "whale", min: 1_000_000 },
  { id: "largeHolder", min: 100_000 },
] as const;
export type Tier = (typeof TIERS)[number]["id"];
export const TierSchema = z.enum(["institutional", "megaWhale", "whale", "largeHolder"]);

export function tierOf(valueUsd: number): Tier | null {
  for (const t of TIERS) if (valueUsd >= t.min) return t.id;
  return null;
}

export const MOVE_KINDS = ["exchangeIn", "exchangeOut", "exchangeToExchange", "mint", "burn", "transfer"] as const;
export type MoveKind = (typeof MOVE_KINDS)[number];

export const ZERO_ADDRESS = "0x0000000000000000000000000000000000000000";

/**
 * Kind of move from the labels of both ends. `exchangeIn` (sent to an exchange) is shown as a possible
 * sale and `exchangeOut` (withdrawn from an exchange) as possible accumulation: neither is a confirmed trade.
 */
export function classifyMove(m: { from: string; to: string; fromExchange: string | null; toExchange: string | null }): MoveKind {
  if (m.from === ZERO_ADDRESS) return "mint";
  if (m.to === ZERO_ADDRESS) return "burn";
  if (m.fromExchange && m.toExchange) return "exchangeToExchange";
  if (m.toExchange) return "exchangeIn";
  if (m.fromExchange) return "exchangeOut";
  return "transfer";
}

/**
 * Whether a large transfer is worth showing. Contract-to-contract transfers (DEX pools, routers, bridges,
 * MEV bots) are noise for a whale feed, unless one end is a known exchange wallet; mints and burns stay.
 */
export function isWhaleMove(m: { kind: MoveKind; fromContract: boolean; toContract: boolean }): boolean {
  if (m.kind !== "transfer") return true;
  return !(m.fromContract && m.toContract);
}

// ------------------------------------------------------------------ exchange wallets

export const ExchangeWalletSchema = z.object({
  chain: z.enum(WHALE_CHAINS),
  /** EVM: lowercase hex. Solana: base58 as published. */
  address: z.string(),
  exchange: z.string(),
  /** hotCold: the exchange's own hot or cold wallet. deposit: a customer deposit address. reserve: listed without that split. */
  kind: z.enum(["hotCold", "deposit", "reserve"]),
});
export type ExchangeWallet = z.infer<typeof ExchangeWalletSchema>;
export const ExchangeWalletsSchema = z.array(ExchangeWalletSchema);

export const ExchangeSourceSchema = z.object({
  exchange: z.string(),
  /** Date of the exchange's proof-of-reserves snapshot. */
  snapshot: IsoDate,
  /** Identifier of the published file (Binance audit id, OKX file name) to skip unchanged downloads. */
  fileId: z.string(),
  url: z.string().url(),
  fetchedAt: IsoDateTime,
  counts: z.record(z.string(), z.number().int()),
});
export const ExchangeSourcesSchema = z.object({ sources: z.array(ExchangeSourceSchema) });

// ------------------------------------------------------------------ moves and wallets

export const MoveSchema = z.object({
  /** tx hash + log index (tokens) or Alchemy's unique id (native). */
  id: z.string(),
  chain: z.enum(WHALE_CHAINS),
  block: z.number().int(),
  time: IsoDateTime,
  tx: z.string(),
  asset: z.string(),
  amount: z.number(),
  usd: z.number(),
  from: z.string(),
  to: z.string(),
  fromExchange: z.string().nullable(),
  toExchange: z.string().nullable(),
  fromContract: z.boolean(),
  toContract: z.boolean(),
  kind: z.enum(MOVE_KINDS),
});
export type Move = z.infer<typeof MoveSchema>;
export const MovesSchema = z.array(MoveSchema);

export const WalletSchema = z.object({
  chain: z.enum(WHALE_CHAINS),
  address: z.string(),
  /** Value of the tracked assets it holds (USD). */
  valueUsd: z.number(),
  tier: TierSchema.nullable(),
  balances: z.array(z.object({ asset: z.string(), amount: z.number(), usd: z.number() })),
  valuedAt: IsoDateTime,
  lastMoveAt: IsoDateTime,
});
export type Wallet = z.infer<typeof WalletSchema>;
export const WalletsSchema = z.array(WalletSchema);

/**
 * Solana has no cheap way to list every large transfer, so the tracker watches chosen wallets: the exchanges' big
 * wallets and the largest holders of each tracked token. One row per watched wallet, with the read cursor.
 */
export const SolWatchSchema = z.object({
  builtAt: IsoDateTime,
  wallets: z.array(
    z.object({
      address: z.string(),
      /** exchange: in an exchange's published list. holder: among the 20 largest holders of `label`. */
      why: z.enum(["exchange", "holder"]),
      /** Exchange name or token symbol. */
      label: z.string(),
      /** Newest transaction signature already read; null before the first read. */
      lastSignature: z.string().nullable(),
      balances: z.array(z.object({ asset: z.string(), amount: z.number() })).nullable(),
      lastActivityAt: IsoDateTime.nullable(),
    }),
  ),
});
export type SolWatch = z.infer<typeof SolWatchSchema>;

export const WhaleStateSchema = z.object({
  chain: z.enum(WHALE_CHAINS),
  /** Last block (or slot) fully read. */
  lastBlock: z.number().int().nullable(),
  /** Native coin read from full blocks (BNB Chain): last block scanned and failed runs in a row. */
  nativeBlock: z.number().int().nullable().optional(),
  nativeFailures: z.number().int().optional(),
  updatedAt: IsoDateTime.nullable(),
  lastRun: z
    .object({
      fromBlock: z.number().int(),
      toBlock: z.number().int(),
      transfersRead: z.number().int(),
      movesKept: z.number().int(),
      walletsValued: z.number().int(),
      /** Compute units spent on Alchemy in the run (sum of the published per-method costs). */
      alchemyCu: z.number().int(),
      publicNodeCalls: z.number().int(),
    })
    .nullable(),
  errors: z.array(z.object({ at: IsoDateTime, message: z.string() })),
});
export type WhaleState = z.infer<typeof WhaleStateSchema>;
