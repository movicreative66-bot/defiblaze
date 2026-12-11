/**
 * Ethereum burn, issuance and network fee → burns_daily.json, eth_daily.json, eth_state.json.
 *
 * - Burn per UTC day: exact, block by block (base fee × gas used + blob fee × blob gas), from
 *   measureFrom on. Days before it (back to London) are estimated: DefiLlama's USD burned that day
 *   ÷ that day's price (needs fetch-market first). The total is the sum of both, so the "earlier"
 *   part is labelled as estimated on the page.
 * - Issuance per UTC day since the Merge: estimated from one sample epoch per day with the
 *   protocol's reward formula (scripts/lib/eth.ts).
 * - Network fee now: base fee of the latest block + suggested priority fee.
 *
 * Every run continues where the last one stopped and has a time budget (ETH_BUDGET_MIN).
 *
 * Run: npm run fetch:eth [-- <tokenId>]
 */
import { addDays, toDay } from "../src/lib/dates";
import {
  BurnsDailySchema,
  EthDailySchema,
  EthStateSchema,
  PriceDailySchema,
  ProtocolDailySchema,
  type BurnRow,
  type EthDayRow,
  type EthState,
} from "../src/lib/schemas";
import { getToken } from "../src/tokens";
import { burnRange, epochAt, firstBlockAtOrAfter, getBlock, issuancePerDay, rpc } from "./lib/eth";
import { readData, writeData } from "./lib/io";
import { markUpdated, recordError } from "./lib/meta";

const dayTs = (d: string) => Date.parse(`${d}T00:00:00Z`) / 1000;

function deciles(values: number[]): number[] {
  const s = [...values].sort((a, b) => a - b);
  return [1, 2, 3, 4, 5, 6, 7, 8, 9].map((k) => {
    const pos = (k / 10) * (s.length - 1);
    const lo = Math.floor(pos);
    const hi = Math.ceil(pos);
    return +(s[lo] + (s[hi] - s[lo]) * (pos - lo)).toFixed(6);
  });
}

async function main() {
  const tokenId = process.argv[2] ?? "eth";
  const token = getToken(tokenId);
  if (!token) throw new Error(`Unknown token ${tokenId}`);
  const config = token.burn;
  if (config.indexer !== "eth-base-fee") throw new Error(`${tokenId} is not an Ethereum base-fee token`);
  const now = new Date();
  const deadline = now.getTime() + Number(process.env.ETH_BUDGET_MIN ?? 20) * 60_000;
  const today = toDay(now);
  const yesterday = addDays(today, -1);

  const prevState = readData(tokenId, "eth_state.json", EthStateSchema);
  const prevRows = readData(tokenId, "eth_daily.json", EthDailySchema) ?? [];
  const rows = new Map<string, EthDayRow>(prevRows.map((r) => [r.date, r]));
  const measuredFrom = prevState?.measuredFrom ?? config.measureFrom;
  const dayStarts = new Map(Object.entries(prevState?.dayStarts ?? {}));
  const row = (date: string): EthDayRow =>
    rows.get(date) ?? { date, burned: null, burnMethod: null, issuance: null, baseFeeDeciles: null };

  let gasNow: EthState["gasNow"] = prevState?.gasNow ?? null;
  let exactDays = 0;
  let issuanceDays = 0;
  let slowBlocks = 0;

  /** Writes everything computed so far (called after each day, so a stopped run keeps its progress). */
  const persist = () => {
    // ---------- estimated burn before measuredFrom (DefiLlama USD ÷ price) ----------
    const protocol = readData(tokenId, "protocol_daily.json", ProtocolDailySchema) ?? [];
    const prices = new Map((readData(tokenId, "price_daily.json", PriceDailySchema) ?? []).map((p) => [p.date, p.price]));
    let estimatedTotal = 0;
    for (const p of protocol) {
      if (p.date < config.burnStart || p.date >= measuredFrom) continue;
      const price = prices.get(p.date);
      if (p.protocolFees == null || !price) continue;
      const eth = p.protocolFees / price;
      estimatedTotal += eth;
      if (rows.get(p.date)?.burnMethod !== "exact") rows.set(p.date, { ...row(p.date), burned: +eth.toFixed(4), burnMethod: "estimated" });
    }

    // Exact days must be contiguous from measuredFrom for the daily rows.
    let coveredThrough: string | null = null;
    for (let d = measuredFrom; d <= yesterday && rows.get(d)?.burnMethod === "exact"; d = addDays(d, 1)) coveredThrough = d;

    const burnRows: BurnRow[] = [{ date: measuredFrom, chain: config.chain, amount: +estimatedTotal.toFixed(4), type: "one_time" }];
    if (coveredThrough)
      for (let d = measuredFrom; d <= coveredThrough; d = addDays(d, 1))
        burnRows.push({ date: d, chain: config.chain, amount: rows.get(d)!.burned!, type: "programmatic" });

    const daily = [...rows.values()].filter((r) => r.date >= config.burnStart && r.date <= yesterday).sort((a, b) => a.date.localeCompare(b.date));
    // Keep only the day-start cache near the measured range.
    const keepFrom = addDays(coveredThrough ?? measuredFrom, -3);
    const state: EthState = {
      updatedAt: now.toISOString(),
      measuredFrom,
      coveredThrough,
      dayStarts: Object.fromEntries([...dayStarts].filter(([d]) => d >= keepFrom).sort(([a], [b]) => a.localeCompare(b))),
      gasNow,
    };

    EthDailySchema.parse(daily);
    BurnsDailySchema.parse(burnRows);
    EthStateSchema.parse(state);
    writeData(tokenId, "eth_daily.json", EthDailySchema, daily);
    writeData(tokenId, "burns_daily.json", BurnsDailySchema, burnRows);
    writeData(tokenId, "eth_state.json", EthStateSchema, state);
    if (coveredThrough === yesterday) markUpdated(tokenId, ["burns"], now);

    return { estimatedTotal, coveredThrough, daily };
  };

  try {
    const fin = await getBlock("finalized");
    // First block of a UTC day. Blocks are ≤ slots, so going back in time the block is at least
    // `finalized − elapsed slots`.
    const startOf = async (d: string) => {
      if (dayStarts.has(d)) return dayStarts.get(d)!;
      const ts = dayTs(d);
      const guess = Math.max(0, fin.number - Math.ceil((fin.timestamp - ts) / 12));
      const hi = Math.min(fin.number, guess + Math.ceil((fin.timestamp - ts) / 12 / 20) + 200);
      const n = await firstBlockAtOrAfter(ts, guess, hi);
      dayStarts.set(d, n);
      return n;
    };

    // ---------- exact burn, oldest missing day first ----------
    for (let d = measuredFrom; d <= yesterday && Date.now() < deadline; d = addDays(d, 1)) {
      if (rows.get(d)?.burnMethod === "exact") continue;
      const end = dayTs(addDays(d, 1));
      if (end > fin.timestamp) break; // day not finalized yet
      const a = await startOf(d);
      const b = await startOf(addDays(d, 1));
      const r = await burnRange(a, b - 1);
      slowBlocks += r.slowBlocks;
      rows.set(d, {
        ...row(d),
        burned: Number(r.burnedWei) / 1e18,
        burnMethod: "exact",
        baseFeeDeciles: deciles(r.baseFeesGwei),
      });
      exactDays++;
      persist();
    }

    // ---------- issuance, newest missing day first (recent days matter most) ----------
    for (let d = yesterday; d >= config.issuanceFrom && Date.now() < deadline; d = addDays(d, -1)) {
      if (rows.get(d)?.issuance != null) continue;
      const iss = await issuancePerDay(epochAt(dayTs(d) + 43_200));
      if (iss) {
        rows.set(d, { ...row(d), issuance: +iss.eth.toFixed(4) });
        issuanceDays++;
        if (issuanceDays % 10 === 0) persist();
      }
    }

    // ---------- network fee now ----------
    const latest = await getBlock("latest");
    const tip = await rpc<string>("eth_maxPriorityFeePerGas", []);
    gasNow = {
      block: latest.number,
      time: new Date(latest.timestamp * 1000).toISOString(),
      baseFeeGwei: Number(latest.baseFeePerGas) / 1e9,
      tipGwei: parseInt(tip, 16) / 1e9,
    };
  } catch (e) {
    recordError(tokenId, "burns", e, now);
    throw e;
  }

  const { estimatedTotal, coveredThrough, daily } = persist();

  const missingIssuance = daily.filter((r) => r.date >= config.issuanceFrom && r.issuance == null).length;
  console.log(
    JSON.stringify({
      measuredFrom,
      coveredThrough,
      exactDays,
      slowBlocks,
      issuanceDays,
      missingIssuance,
      estimatedEarlier: Math.round(estimatedTotal),
      lastDay: coveredThrough ? rows.get(coveredThrough) : null,
      gasNow,
    }),
  );
}

main().catch((e) => {
  console.error(e instanceof Error ? e.message : e);
  process.exit(1);
});
