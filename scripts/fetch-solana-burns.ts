/**
 * Burns of a Solana token burned by fixed wallets (today: PUMP), → solana_burns.json,
 * burns_daily.json, solana_state.json.
 *
 * - Daily burns: every SPL `burn`/`burnChecked` of the mint from each burner's token account,
 *   found by reading every transaction of that account (the accounts also swap, so most
 *   transactions are not burns). Reading resumes where the last run stopped; a run that hits its
 *   time budget keeps what it read and the next run catches up. A day only gets its row once every
 *   account has been read past its end.
 * - Total: the mint authority is revoked, so supply only goes down by burning:
 *   burned = initial supply − current supply. Everything burned before the first measured day
 *   (and any burn by other wallets) is one "earlier" row, so the total is always exact.
 *
 * Market and protocol data for these tokens come from fetch-market.ts (DefiLlama + CMC).
 *
 * Run: npm run fetch:solana-burns [-- <tokenId>]   (env SOLANA_BUDGET_MIN, default 25)
 */
import { addDays, toDay } from "../src/lib/dates";
import {
  BurnsDailySchema,
  SolanaBurnsSchema,
  SolanaStateSchema,
  type BurnRow,
  type SolanaBurn,
  type SolanaState,
} from "../src/lib/schemas";
import { getToken } from "../src/tokens";
import type { SolanaBurnConfig } from "../src/tokens/types";
import { readData, writeData } from "./lib/io";
import { markUpdated, recordError } from "./lib/meta";
import { burnsInTransaction, pickRpc, signaturesSince, tokenSupply, type Rpc, type SignatureInfo } from "./lib/solana";

function toDecimal(raw: bigint, decimals: number): string {
  const scale = 10n ** BigInt(decimals);
  const neg = raw < 0n;
  const a = neg ? -raw : raw;
  const frac = (a % scale).toString().padStart(decimals, "0").replace(/0+$/, "");
  return `${neg ? "-" : ""}${a / scale}${frac ? `.${frac}` : ""}`;
}
function toRaw(s: string, decimals: number): bigint {
  const [i, f = ""] = s.split(".");
  return BigInt(i) * 10n ** BigInt(decimals) + BigInt((f + "0".repeat(decimals)).slice(0, decimals) || "0");
}

interface ScanResult {
  burns: SolanaBurn[];
  lastSignature: string | null;
  scannedThrough: number;
  drained: boolean;
  read: number;
}

/** Reads one burner account's new transactions, oldest first, until done or out of time. */
async function scanAccount(
  rpc: Rpc,
  config: SolanaBurnConfig,
  burner: SolanaBurnConfig["burners"][number],
  cursor: SolanaState["cursors"][string] | undefined,
  startMs: number,
  deadline: number,
): Promise<ScanResult> {
  const listedAt = Date.now();
  const sigs: SignatureInfo[] = await signaturesSince(rpc, burner.tokenAccount, cursor?.lastSignature ?? null, cursor ? null : startMs);
  const burns: SolanaBurn[] = [];
  let lastSignature = cursor?.lastSignature ?? null;
  let scannedThrough = cursor?.scannedThrough ?? startMs;
  let read = 0;

  // Fixed-size chunks so the cursor only advances over a fully read, contiguous prefix.
  const chunk = Math.max(1, rpc.concurrency);
  for (let i = 0; i < sigs.length; i += chunk) {
    if (Date.now() > deadline) return { burns, lastSignature, scannedThrough, drained: false, read };
    const part = sigs.slice(i, i + chunk);
    const results = await Promise.all(
      part.map((s) => (s.err ? Promise.resolve("failed" as const) : burnsInTransaction(rpc, s.signature, config.mint, burner.tokenAccount))),
    );
    for (let j = 0; j < part.length; j++) {
      const s = part[j];
      const r = results[j];
      // Not served yet: stop here and retry it on the next run.
      if (r === null) return { burns, lastSignature, scannedThrough, drained: false, read };
      read++;
      if (r !== "failed" && !r.failed) {
        for (const b of r.burns) {
          const time = r.blockTime * 1000;
          burns.push({
            id: `${s.signature}:${b.index}`,
            time,
            date: toDay(new Date(time)),
            burner: burner.wallet,
            amount: toDecimal(b.rawAmount, config.decimals),
          });
        }
      }
      lastSignature = s.signature;
      if (s.blockTime !== null) scannedThrough = Math.max(scannedThrough, s.blockTime * 1000);
    }
  }
  // Everything listed was read: the account is read through the moment it was listed.
  return { burns, lastSignature, scannedThrough: Math.max(scannedThrough, listedAt - 60_000), drained: true, read };
}

/**
 * Reads one burner account backwards (newest first) over [fromMs, untilMs): the days before the
 * current measuredFrom. `before` is the oldest transaction already read; progress survives the
 * time budget.
 */
async function backfillAccount(
  rpc: Rpc,
  config: SolanaBurnConfig,
  burner: SolanaBurnConfig["burners"][number],
  fromMs: number,
  untilMs: number,
  before: string | null,
  deadline: number,
): Promise<{ burns: SolanaBurn[]; before: string | null; done: boolean; read: number }> {
  // List the range, newest first.
  const sigs: SignatureInfo[] = [];
  let cursor = before ?? undefined;
  let reachedStart = false;
  for (;;) {
    const page = await rpc.call<SignatureInfo[]>("getSignaturesForAddress", [
      burner.tokenAccount,
      { limit: 1000, ...(cursor ? { before: cursor } : {}), commitment: "finalized" },
    ]);
    for (const s of page) {
      const t = s.blockTime === null ? null : s.blockTime * 1000;
      if (t !== null && t < fromMs) {
        reachedStart = true;
        break;
      }
      if (t === null || t < untilMs) sigs.push(s);
    }
    if (reachedStart || page.length < 1000) break;
    cursor = page[page.length - 1].signature;
  }

  const burns: SolanaBurn[] = [];
  let last = before;
  let read = 0;
  const chunk = Math.max(1, rpc.concurrency);
  for (let i = 0; i < sigs.length; i += chunk) {
    if (Date.now() > deadline) return { burns, before: last, done: false, read };
    const part = sigs.slice(i, i + chunk);
    const results = await Promise.all(
      part.map((s) => (s.err ? Promise.resolve("failed" as const) : burnsInTransaction(rpc, s.signature, config.mint, burner.tokenAccount))),
    );
    for (let j = 0; j < part.length; j++) {
      const r = results[j];
      if (r === null) return { burns, before: last, done: false, read };
      read++;
      if (r !== "failed" && !r.failed) {
        for (const b of r.burns) {
          const time = r.blockTime * 1000;
          burns.push({ id: `${part[j].signature}:${b.index}`, time, date: toDay(new Date(time)), burner: burner.wallet, amount: toDecimal(b.rawAmount, config.decimals) });
        }
      }
      last = part[j].signature;
    }
  }
  return { burns, before: last, done: true, read };
}

async function main() {
  const tokenId = process.argv[2] ?? "pump";
  const token = getToken(tokenId);
  if (!token) throw new Error(`Unknown token ${tokenId}`);
  const config = token.burn;
  if (config.indexer !== "solana-spl-burn") throw new Error(`${tokenId} is not a Solana burn token`);
  const now = new Date();
  const budgetMin = Number(process.env.SOLANA_BUDGET_MIN ?? 25);
  const deadline = now.getTime() + budgetMin * 60_000;

  const prev = readData(tokenId, "solana_state.json", SolanaStateSchema);
  const prevBurns = readData(tokenId, "solana_burns.json", SolanaBurnsSchema) ?? [];
  let measuredFrom = prev?.measuredFrom ?? config.measureFrom;
  const startMs = Date.parse(`${measuredFrom}T00:00:00Z`);
  // Older days to load (a date before measuredFrom), from the env or an unfinished earlier run.
  const backfillFrom = process.env.SOLANA_BACKFILL_FROM || prev?.backfill?.from;
  let backfill: SolanaState["backfill"] =
    backfillFrom && /^\d{4}-\d{2}-\d{2}$/.test(backfillFrom) && backfillFrom < measuredFrom
      ? {
          from: backfillFrom,
          accounts: Object.fromEntries(
            config.burners.map((b) => [b.tokenAccount, prev?.backfill?.from === backfillFrom ? (prev.backfill.accounts[b.tokenAccount] ?? { before: null, done: false }) : { before: null, done: false }]),
          ),
        }
      : undefined;
  const backfillBurns: SolanaBurn[] = [];
  const backfillRead: number[] = [];

  let rpc: Rpc;
  let scans: ScanResult[];
  let supplyRaw: bigint;
  try {
    rpc = await pickRpc();
    scans = [];
    // One account at a time: on the public endpoint the rate limit is shared anyway.
    for (const b of config.burners) scans.push(await scanAccount(rpc, config, b, prev?.cursors[b.tokenAccount], startMs, deadline));
    supplyRaw = (await tokenSupply(rpc, config.mint)).raw;
    // Then, with the time left, older days.
    if (backfill) {
      const fromMs = Date.parse(`${backfill.from}T00:00:00Z`);
      for (const b of config.burners) {
        const acc = backfill.accounts[b.tokenAccount];
        if (acc.done) continue;
        const r = await backfillAccount(rpc, config, b, fromMs, startMs, acc.before, deadline);
        backfill.accounts[b.tokenAccount] = { before: r.before, done: r.done };
        backfillBurns.push(...r.burns);
        backfillRead.push(r.read);
      }
    }
  } catch (e) {
    recordError(tokenId, "burns", e, now);
    throw e;
  }

  // ---------- burns ----------
  const byId = new Map(prevBurns.map((b) => [b.id, b]));
  for (const s of scans) for (const b of s.burns) if (b.date >= measuredFrom) byId.set(b.id, b);
  for (const b of backfillBurns) if (b.date >= backfill!.from) byId.set(b.id, b);
  // Every account reached the backfill start: those days are now measured.
  if (backfill && Object.values(backfill.accounts).every((a) => a.done)) {
    measuredFrom = backfill.from;
    backfill = undefined;
  }
  const allBurns = [...byId.values()].sort((a, b) => a.time - b.time || a.id.localeCompare(b.id));

  const yesterday = addDays(toDay(now), -1);
  // Last day every account is read past the end of.
  const minThrough = Math.min(...scans.map((s) => s.scannedThrough));
  let coveredThrough: string | null = addDays(toDay(new Date(minThrough)), -1);
  if (coveredThrough > yesterday) coveredThrough = yesterday;
  if (coveredThrough < measuredFrom) coveredThrough = null;
  const drained = scans.every((s) => s.drained);

  const initialRaw = toRaw(String(config.initialSupply), config.decimals);
  const burnedNowRaw = initialRaw - supplyRaw;
  const measuredRaw = allBurns
    .filter((b) => b.date >= measuredFrom)
    .reduce((sum, b) => sum + toRaw(b.amount, config.decimals), 0n);
  // With every account read up to now, "earlier" is exact: all burns minus the measured ones.
  // While catching up, keep the last exact value.
  let earlierRaw: bigint | null = prev?.earlier != null ? toRaw(String(prev.earlier), config.decimals) : null;
  if (drained || earlierRaw === null || measuredFrom !== prev?.measuredFrom) earlierRaw = burnedNowRaw - measuredRaw;
  if (earlierRaw < 0n) earlierRaw = 0n;
  const earlier = Number(toDecimal(earlierRaw, config.decimals));

  const perDay = new Map<string, bigint>();
  if (coveredThrough) for (let d = measuredFrom; d <= coveredThrough; d = addDays(d, 1)) perDay.set(d, 0n);
  for (const b of allBurns) if (perDay.has(b.date)) perDay.set(b.date, perDay.get(b.date)! + toRaw(b.amount, config.decimals));
  const rows: BurnRow[] = [
    { date: measuredFrom, chain: config.chain, amount: earlier, type: "one_time" },
    ...[...perDay]
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([date, raw]) => ({ date, chain: config.chain, amount: Number(toDecimal(raw, config.decimals)), type: "programmatic" as const })),
  ];

  const state: SolanaState = {
    updatedAt: now.toISOString(),
    ...(backfill ? { backfill } : {}),
    measuredFrom,
    coveredThrough,
    cursors: Object.fromEntries(
      config.burners.map((b, i) => [b.tokenAccount, { lastSignature: scans[i].lastSignature, scannedThrough: scans[i].scannedThrough }]),
    ),
    supply: Number(toDecimal(supplyRaw, config.decimals)),
    earlier,
  };

  // Validate everything before writing anything.
  SolanaBurnsSchema.parse(allBurns);
  BurnsDailySchema.parse(rows);
  SolanaStateSchema.parse(state);
  writeData(tokenId, "solana_burns.json", SolanaBurnsSchema, allBurns);
  writeData(tokenId, "burns_daily.json", BurnsDailySchema, rows);
  writeData(tokenId, "solana_state.json", SolanaStateSchema, state);
  // Only a run that reached the present counts as a fresh burn update.
  if (drained) markUpdated(tokenId, ["burns"], now);

  console.log(
    JSON.stringify({
      rpc: rpc.label,
      measuredFrom,
      coveredThrough,
      drained,
      read: scans.map((s) => s.read),
      backfill: backfill ? { from: backfill.from, pending: true, read: backfillRead } : backfillRead.length ? { done: true, read: backfillRead } : null,
      burns: allBurns.length,
      dailyRows: rows.length - 1,
      earlier: Math.round(earlier),
      burnedTotal: Math.round(Number(toDecimal(burnedNowRaw, config.decimals))),
      lastFullDay: coveredThrough ? Math.round(Number(toDecimal(perDay.get(coveredThrough) ?? 0n, config.decimals))) : null,
    }),
  );
}

main().catch((e) => {
  console.error(e instanceof Error ? e.message : e);
  process.exit(1);
});
