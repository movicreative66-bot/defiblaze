/**
 * Hyperliquid info API (official, free, no key): POST https://api.hyperliquid.xyz/info.
 * Request types and fields used here are listed, with what each was checked against, in
 * docs/DATA_SOURCES.md.
 */
import { z } from "zod";
import { fetchJson } from "./http";

const URL = "https://api.hyperliquid.xyz/info";

async function info<T extends z.ZodType>(body: Record<string, unknown>, schema: T, label: string) {
  return fetchJson(URL, schema, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
    label: `Hyperliquid ${label}`,
    timeoutMs: 60_000,
  });
}

const Num = z.string().regex(/^-?\d+(\.\d+)?$/);

// ---------- token supply ----------
const TokenDetailsSchema = z.object({
  totalSupply: Num,
  circulatingSupply: Num,
  markPx: Num,
  midPx: Num.nullable().optional(),
  prevDayPx: Num,
});

export async function tokenDetails(tokenId: string) {
  const r = await info({ type: "tokenDetails", tokenId }, TokenDetailsSchema, "tokenDetails");
  return {
    totalSupply: Number(r.totalSupply),
    circulatingSupply: Number(r.circulatingSupply),
    price: Number(r.midPx ?? r.markPx),
    prevDayPrice: Number(r.prevDayPx),
  };
}

// ---------- balances ----------
const SpotStateSchema = z.object({
  balances: z.array(z.object({ coin: z.string(), total: Num })),
});

export async function spotBalance(user: string, coin: string) {
  const r = await info({ type: "spotClearinghouseState", user }, SpotStateSchema, "spotClearinghouseState");
  return Number(r.balances.find((b) => b.coin === coin)?.total ?? 0);
}

const DelegatorSummarySchema = z.object({
  delegated: Num,
  undelegated: Num,
  totalPendingWithdrawal: Num,
});

/** Staked HYPE of a user: delegated + undelegated (still in staking) + pending withdrawals. */
export async function stakedBalance(user: string) {
  const r = await info({ type: "delegatorSummary", user }, DelegatorSummarySchema, "delegatorSummary");
  return Number(r.delegated) + Number(r.undelegated) + Number(r.totalPendingWithdrawal);
}

// ---------- fills ----------
const FillSchema = z.object({
  coin: z.string(),
  px: Num,
  sz: Num,
  side: z.enum(["B", "A"]),
  time: z.number().int(),
  oid: z.number().int(),
  fee: Num,
  feeToken: z.string(),
});
export type Fill = z.infer<typeof FillSchema>;

/** The API returns at most this many fills per call (and only the 10,000 most recent overall). */
const FILLS_PAGE = 2000;

/** Every fill of `user` from `startTime` (ms, inclusive) to now, aggregated by time, oldest first. */
export async function fillsSince(user: string, startTime: number): Promise<Fill[]> {
  const out = new Map<string, Fill>();
  let start = startTime;
  for (let page = 0; page < 20; page++) {
    const fills = await info(
      { type: "userFillsByTime", user, startTime: start, aggregateByTime: true },
      z.array(FillSchema),
      "userFillsByTime",
    );
    for (const f of fills) out.set(`${f.time}:${f.oid}`, f);
    if (fills.length < FILLS_PAGE) break;
    const last = Math.max(...fills.map((f) => f.time));
    // Next page starts at the last time again (inclusive) so fills sharing it are not skipped.
    if (last <= start) break;
    start = last;
  }
  return [...out.values()].sort((a, b) => a.time - b.time || a.oid - b.oid);
}

// ---------- ledger ----------
const LedgerSchema = z.array(
  z.object({
    time: z.number().int(),
    hash: z.string(),
    delta: z
      .object({
        type: z.string(),
        token: z.string().optional(),
        amount: Num.optional(),
        user: z.string().optional(),
        destination: z.string().optional(),
      })
      .loose(),
  }),
);
export type LedgerUpdate = z.infer<typeof LedgerSchema>[number];

/** Non-funding ledger updates of `user` from `startTime` (ms) to now, paged, oldest first. */
export async function ledgerSince(user: string, startTime: number): Promise<LedgerUpdate[]> {
  const out = new Map<string, LedgerUpdate>();
  let start = startTime;
  for (let page = 0; page < 50; page++) {
    const rows = await info({ type: "userNonFundingLedgerUpdates", user, startTime: start }, LedgerSchema, "ledger");
    if (rows.length === 0) break;
    let added = 0;
    for (const r of rows) {
      const key = `${r.time}:${r.hash}:${r.delta.type}:${r.delta.destination ?? ""}:${r.delta.amount ?? ""}`;
      if (!out.has(key)) added++;
      out.set(key, r);
    }
    const last = Math.max(...rows.map((r) => r.time));
    if (added === 0 || last < start) break;
    start = last + 1;
  }
  return [...out.values()].sort((a, b) => a.time - b.time);
}

// ---------- volume ----------
const CtxSchema = z.object({ dayNtlVlm: Num });
const PerpMetaCtxSchema = z.tuple([z.unknown(), z.array(CtxSchema)]);

/** Official rolling 24h notional volume, perps and spot, summed over every market. */
export async function volume24h() {
  const [perp, spot] = await Promise.all([
    info({ type: "metaAndAssetCtxs" }, PerpMetaCtxSchema, "metaAndAssetCtxs"),
    info({ type: "spotMetaAndAssetCtxs" }, PerpMetaCtxSchema, "spotMetaAndAssetCtxs"),
  ]);
  const sum = (ctxs: { dayNtlVlm: string }[]) => ctxs.reduce((s, c) => s + Number(c.dayNtlVlm), 0);
  return { perp: sum(perp[1]), spot: sum(spot[1]) };
}
