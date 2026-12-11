/**
 * BEP-20 token on BNB Chain that is minted (emissions) and burned by sending it to 0x…dEaD
 * (today: CAKE) → burns_daily.json, supply_daily.json, cake_state.json.
 *
 * At the start of every UTC day (first block of the day, state at the end of the block before it,
 * read with Alchemy archive `eth_call`):
 * - totalSupply(): the token never destroys supply, so its growth over a day is what was minted;
 * - balanceOf(0x…dEaD): its growth over a day is what was burned, and the balance is the total
 *   burned ever.
 * Both are exact. Day-start blocks are reused from data/bnb/bnb_state.json when present.
 *
 * Run: npm run fetch:cake [-- <tokenId>]   (env CAKE_BUDGET_MIN, default 10)
 */
import { z } from "zod";
import { addDays, toDay } from "../src/lib/dates";
import {
  BnbStateSchema,
  BurnsDailySchema,
  EthDailySchema,
  IsoDate,
  IsoDateTime,
  type BurnRow,
  type EthDayRow,
} from "../src/lib/schemas";
import { getToken } from "../src/tokens";
import { blockNumber, firstBlockAtOrAfter, rpc, rpcCalls } from "./lib/bsc";
import { readData, writeData } from "./lib/io";
import { markUpdated, recordError } from "./lib/meta";

const CakeStateSchema = z.object({
  updatedAt: IsoDateTime,
  measuredFrom: IsoDate,
  coveredThrough: IsoDate.nullable(),
  /** Day start block, total supply and burn address balance there (token units, decimal strings). */
  days: z.record(IsoDate, z.object({ block: z.number().int().nonnegative(), totalSupply: z.string(), burned: z.string() })),
});
type CakeState = z.infer<typeof CakeStateSchema>;

const dayTs = (d: string) => Date.parse(`${d}T00:00:00Z`) / 1000;
const hex = (n: number) => "0x" + n.toString(16);

function units(raw: bigint, decimals: number): string {
  const scale = 10n ** BigInt(decimals);
  const neg = raw < 0n;
  const a = neg ? -raw : raw;
  const frac = (a % scale).toString().padStart(decimals, "0").replace(/0+$/, "");
  return `${neg ? "-" : ""}${a / scale}${frac ? `.${frac}` : ""}`;
}
const raw = (s: string, decimals: number) => {
  const [i, f = ""] = s.split(".");
  return BigInt(i) * 10n ** BigInt(decimals) + BigInt((f + "0".repeat(decimals)).slice(0, decimals) || "0");
};

async function main() {
  const tokenId = process.argv[2] ?? "cake";
  const token = getToken(tokenId);
  if (!token) throw new Error(`Unknown token ${tokenId}`);
  const config = token.burn;
  if (config.indexer !== "bep20-mint-burn") throw new Error(`${tokenId} is not a BEP-20 mint/burn token`);
  const now = new Date();
  const deadline = now.getTime() + Number(process.env.CAKE_BUDGET_MIN ?? 10) * 60_000;
  const today = toDay(now);
  const yesterday = addDays(today, -1);
  const dec = config.decimals;

  const prev = readData(tokenId, "cake_state.json", CakeStateSchema);
  const measuredFrom = prev?.measuredFrom ?? config.measureFrom;
  const days = new Map(Object.entries(prev?.days ?? {}));
  // Day-start blocks already found for BNB (same chain, same UTC days).
  const bnbDays = readData("bnb", "bnb_state.json", BnbStateSchema)?.days ?? {};

  const call = async (data: string, block: number) => BigInt(await rpc<string>("eth_call", [{ to: config.tokenAddress, data }, hex(block)]));
  const balanceOfBurn = "0x70a08231" + config.burnAddress.slice(2).toLowerCase().padStart(64, "0");

  let newDays = 0;
  try {
    const head = await blockNumber("latest");
    let lo = 1;
    for (let d = measuredFrom; d <= today && Date.now() < deadline; d = addDays(d, 1)) {
      const known = days.get(d);
      if (known) {
        lo = known.block;
        continue;
      }
      const block = bnbDays[d]?.block ?? (await firstBlockAtOrAfter(dayTs(d), lo, head.number));
      const [supply, burned] = await Promise.all([call("0x18160ddd", block - 1), call(balanceOfBurn, block - 1)]);
      days.set(d, { block, totalSupply: units(supply, dec), burned: units(burned, dec) });
      lo = block;
      newDays++;
    }
  } catch (e) {
    recordError(tokenId, "burns", e, now);
    throw e;
  }

  let coveredThrough: string | null = null;
  for (let d = measuredFrom; d <= yesterday && days.has(d) && days.has(addDays(d, 1)); d = addDays(d, 1)) coveredThrough = d;

  const supplyRows: EthDayRow[] = [];
  const burnRows: BurnRow[] = [];
  const start = days.get(measuredFrom);
  // Everything burned before the first measured day: the burn address balance at its start.
  if (start) burnRows.push({ date: measuredFrom, chain: config.chain, amount: Number(start.burned), type: "one_time" });
  if (coveredThrough)
    for (let d = measuredFrom; d <= coveredThrough; d = addDays(d, 1)) {
      const a = days.get(d)!;
      const b = days.get(addDays(d, 1))!;
      const minted = Number(units(raw(b.totalSupply, dec) - raw(a.totalSupply, dec), dec));
      const burned = Number(units(raw(b.burned, dec) - raw(a.burned, dec), dec));
      supplyRows.push({ date: d, burned, burnMethod: "exact", issuance: minted, baseFeeDeciles: null });
      burnRows.push({ date: d, chain: config.chain, amount: burned, type: "programmatic" });
    }

  const state: CakeState = {
    updatedAt: now.toISOString(),
    measuredFrom,
    coveredThrough,
    days: Object.fromEntries([...days].sort(([a], [b]) => a.localeCompare(b))),
  };
  EthDailySchema.parse(supplyRows);
  BurnsDailySchema.parse(burnRows);
  CakeStateSchema.parse(state);
  writeData(tokenId, "supply_daily.json", EthDailySchema, supplyRows);
  writeData(tokenId, "burns_daily.json", BurnsDailySchema, burnRows);
  writeData(tokenId, "cake_state.json", CakeStateSchema, state);
  if (coveredThrough === yesterday) markUpdated(tokenId, ["burns"], now);

  const last = supplyRows.at(-1);
  const sum = (k: "issuance" | "burned", n: number) => supplyRows.slice(-n).reduce((s, r) => s + (r[k] ?? 0), 0);
  console.log(
    JSON.stringify({
      measuredFrom,
      coveredThrough,
      newDays,
      lastDay: last ? { date: last.date, minted: Math.round(last.issuance ?? 0), burned: Math.round(last.burned ?? 0) } : null,
      last30: { minted: Math.round(sum("issuance", 30)), burned: Math.round(sum("burned", 30)) },
      burnedTotal: Math.round(Number(days.get(coveredThrough ? addDays(coveredThrough, 1) : measuredFrom)?.burned ?? 0)),
      rpcCalls,
    }),
  );
}

main().catch((e) => {
  console.error(e instanceof Error ? e.message : e);
  process.exit(1);
});
