/**
 * SOL (Solana's native token): issuance vs burn per day → supply_daily.json, burns_daily.json,
 * sol_state.json.
 *
 * Issuance: every run reads getInflationGovernor, getInflationRate and getSupply (Solana JSON-RPC)
 * and keeps one snapshot per UTC day. A day's issuance = inflation rate × total supply ÷ 365.242199
 * (Solana's year). Days before the first snapshot are rebuilt with the governor's schedule: the
 * rate falls by `taper` (15%) per year down to `terminal`, and the supply of the day before =
 * supply − issuance + burn.
 *
 * Burn: half of every base fee is burned. DefiLlama's Solana revenue series is that burned part in
 * USD (methodology in its dimension-adapters fees/solana.ts), so SOL burned ≈ revenue ÷ the day's
 * price (price_daily.json). Needs fetch-market to have run first. Every burn row is an estimate.
 *
 * Run: npm run fetch:sol [-- <tokenId>]
 */
import { addDays, toDay } from "../src/lib/dates";
import {
  BurnsDailySchema,
  EthDailySchema,
  PriceDailySchema,
  ProtocolDailySchema,
  SolStateSchema,
  type BurnRow,
  type EthDayRow,
  type SolState,
} from "../src/lib/schemas";
import { getToken } from "../src/tokens";
import { readData, writeData } from "./lib/io";
import { markUpdated, recordError } from "./lib/meta";
import { pickRpc } from "./lib/solana";

const DAYS_PER_YEAR = 365.242199;
const LAMPORTS = 1e9;

async function main() {
  const tokenId = process.argv[2] ?? "sol";
  const token = getToken(tokenId);
  if (!token) throw new Error(`Unknown token ${tokenId}`);
  const config = token.burn;
  if (config.indexer !== "sol-fee-burn") throw new Error(`${tokenId} is not a Solana fee-burn token`);
  const now = new Date();
  const today = toDay(now);
  const yesterday = addDays(today, -1);

  const prev = readData(tokenId, "sol_state.json", SolStateSchema);
  const snapshots = { ...(prev?.snapshots ?? {}) };
  let governor = prev?.governor ?? null;

  try {
    const rpc = await pickRpc();
    const [gov, rate, supply] = await Promise.all([
      rpc.call<{ initial: number; terminal: number; taper: number; foundation: number; foundationTerm: number }>("getInflationGovernor", []),
      rpc.call<{ epoch: number; total: number; validator: number; foundation: number }>("getInflationRate", []),
      rpc.call<{ value: { total: number; circulating: number } }>("getSupply", [{ excludeNonCirculatingAccountsList: true }]),
    ]);
    governor = { initial: gov.initial, terminal: gov.terminal, taper: gov.taper };
    // The first reading of a day stays: it is the closest to the day's start.
    snapshots[today] ??= {
      at: now.toISOString(),
      epoch: rate.epoch,
      rate: rate.total,
      totalSupply: supply.value.total / LAMPORTS,
      circulatingSupply: supply.value.circulating / LAMPORTS,
    };
  } catch (e) {
    recordError(tokenId, "burns", e, now);
    if (!governor || Object.keys(snapshots).length === 0) throw e;
  }
  if (!governor) throw new Error("No inflation governor");

  // ---------- burn per day: DefiLlama burned fees (USD) ÷ price ----------
  const protocol = readData(tokenId, "protocol_daily.json", ProtocolDailySchema) ?? [];
  const prices = new Map((readData(tokenId, "price_daily.json", PriceDailySchema) ?? []).map((p) => [p.date, p.price]));
  const burnedSol = new Map<string, number>();
  for (const r of protocol) {
    const price = prices.get(r.date);
    if (r.protocolFees != null && price && price > 0 && r.date <= yesterday) burnedSol.set(r.date, r.protocolFees / price);
  }
  // Last day with a burn value: the rows stop there so issuance and burn always cover the same days.
  const coveredThrough = [...burnedSol.keys()].filter((d) => d >= config.measureFrom).sort().at(-1) ?? null;

  // ---------- issuance per day ----------
  const snapDays = Object.keys(snapshots).sort();
  const anchorDay = snapDays[0];
  const anchor = snapshots[anchorDay];
  const supplyRows: EthDayRow[] = [];
  if (coveredThrough) {
    const issuance = new Map<string, number>();
    // From the first snapshot back to measureFrom: the schedule, walking the supply backwards.
    let supplyAfter = anchor.totalSupply;
    for (let d = addDays(anchorDay, -1); d >= config.measureFrom; d = addDays(d, -1)) {
      const years = (Date.parse(anchorDay) - Date.parse(d)) / 86_400_000 / DAYS_PER_YEAR;
      const rate = Math.max(governor.terminal, anchor.rate / (1 - governor.taper) ** years);
      // supply(d) × (1 + rate/year) − burn(d) = supply(d+1)
      const supplyAt = (supplyAfter + (burnedSol.get(d) ?? 0)) / (1 + rate / DAYS_PER_YEAR);
      issuance.set(d, (supplyAt * rate) / DAYS_PER_YEAR);
      supplyAfter = supplyAt;
    }
    // From the first snapshot on: each day's own reading, or the last one before it.
    let last = anchor;
    for (let d = anchorDay; d <= coveredThrough; d = addDays(d, 1)) {
      last = snapshots[d] ?? last;
      issuance.set(d, (last.totalSupply * last.rate) / DAYS_PER_YEAR);
    }
    for (let d = config.measureFrom; d <= coveredThrough; d = addDays(d, 1)) {
      const burned = burnedSol.get(d);
      supplyRows.push({
        date: d,
        burned: burned ?? null,
        burnMethod: burned != null ? "estimated" : null,
        issuance: +(issuance.get(d) ?? 0).toFixed(2),
        baseFeeDeciles: null,
      });
    }
  }

  // ---------- burns_daily.json: every day DefiLlama has, the earlier ones in one row ----------
  const burnRows: BurnRow[] = [];
  const earlier = [...burnedSol].filter(([d]) => d < config.measureFrom).reduce((s, [, v]) => s + v, 0);
  if (earlier > 0) burnRows.push({ date: addDays(config.measureFrom, -1), chain: config.chain, amount: earlier, type: "one_time" });
  for (const [date, amount] of [...burnedSol].filter(([d]) => d >= config.measureFrom).sort(([a], [b]) => a.localeCompare(b)))
    burnRows.push({ date, chain: config.chain, amount, type: "programmatic" });

  const state: SolState = { updatedAt: now.toISOString(), coveredThrough, governor, snapshots };
  EthDailySchema.parse(supplyRows);
  BurnsDailySchema.parse(burnRows);
  SolStateSchema.parse(state);
  writeData(tokenId, "supply_daily.json", EthDailySchema, supplyRows);
  writeData(tokenId, "burns_daily.json", BurnsDailySchema, burnRows);
  writeData(tokenId, "sol_state.json", SolStateSchema, state);
  if (coveredThrough && coveredThrough >= addDays(yesterday, -1)) markUpdated(tokenId, ["burns"], now);

  const sum = (k: "issuance" | "burned", n: number) => supplyRows.slice(-n).reduce((s, r) => s + (r[k] ?? 0), 0);
  console.log(
    JSON.stringify({
      coveredThrough,
      snapshot: snapshots[today] ?? null,
      last30: { issued: Math.round(sum("issuance", 30)), burned: Math.round(sum("burned", 30)) },
      burnedBefore: Math.round(earlier),
      rows: supplyRows.length,
    }),
  );
}

main().catch((e) => {
  console.error(e instanceof Error ? e.message : e);
  process.exit(1);
});
