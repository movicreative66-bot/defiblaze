/**
 * Token kept in an on-chain reserve instead of burned (today: LINK and the Chainlink Reserve,
 * address published at metrics.chain.link/reserve) → burns_daily.json, supply_daily.json,
 * reserve_state.json.
 *
 * - Daily: balanceOf(reserve) at the start of each UTC day (state at the end of the block before
 *   the day's first block), read with Alchemy archive eth_call on Ethereum. Growth over a day is
 *   what the reserve accumulated ("programmatic" row); the balance before the first measured day
 *   is one "earlier" row.
 * - Released vs accumulated: CoinMarketCap's circulating supply (from market.json, so
 *   fetch-market runs first) is saved once per UTC day from the first run on. Its growth is what
 *   was released into circulation; supply_daily.json pairs it with what the reserve took.
 *
 * Run: npm run fetch:reserve [-- <tokenId>]   (env RESERVE_BUDGET_MIN, default 10)
 */
import { z } from "zod";
import { addDays, toDay } from "../src/lib/dates";
import { BurnsDailySchema, EthDailySchema, IsoDate, IsoDateTime, MarketSchema, type BurnRow, type EthDayRow } from "../src/lib/schemas";
import { getToken } from "../src/tokens";
import { firstBlockAtOrAfter, getBlock, rpc } from "./lib/eth";
import { readData, writeData } from "./lib/io";
import { markUpdated, recordError } from "./lib/meta";

const ReserveStateSchema = z.object({
  updatedAt: IsoDateTime,
  measuredFrom: IsoDate,
  coveredThrough: IsoDate.nullable(),
  /** Day start block and reserve balance there (token units, decimal string). */
  days: z.record(IsoDate, z.object({ block: z.number().int().nonnegative(), balance: z.string() })),
  /** CoinMarketCap circulating supply, first value seen each UTC day. */
  circulating: z.record(IsoDate, z.number().nonnegative()),
  balanceNow: z.number().nonnegative().nullable(),
});
type ReserveState = z.infer<typeof ReserveStateSchema>;

const dayTs = (d: string) => Date.parse(`${d}T00:00:00Z`) / 1000;
const hex = (n: number) => "0x" + n.toString(16);

function units(raw: bigint, decimals: number): string {
  const scale = 10n ** BigInt(decimals);
  const neg = raw < 0n;
  const a = neg ? -raw : raw;
  const frac = (a % scale).toString().padStart(decimals, "0").replace(/0+$/, "");
  return `${neg ? "-" : ""}${a / scale}${frac ? `.${frac}` : ""}`;
}
const toRaw = (s: string, decimals: number) => {
  const [i, f = ""] = s.split(".");
  return BigInt(i) * 10n ** BigInt(decimals) + BigInt((f + "0".repeat(decimals)).slice(0, decimals) || "0");
};

async function main() {
  const tokenId = process.argv[2] ?? "link";
  const token = getToken(tokenId);
  if (!token) throw new Error(`Unknown token ${tokenId}`);
  const config = token.burn;
  if (config.indexer !== "erc20-reserve") throw new Error(`${tokenId} is not a reserve token`);
  const now = new Date();
  const deadline = now.getTime() + Number(process.env.RESERVE_BUDGET_MIN ?? 10) * 60_000;
  const today = toDay(now);
  const yesterday = addDays(today, -1);
  const dec = config.decimals;

  const prev = readData(tokenId, "reserve_state.json", ReserveStateSchema);
  const measuredFrom = prev?.measuredFrom ?? config.measureFrom;
  const days = new Map(Object.entries(prev?.days ?? {}));
  const circulating = new Map(Object.entries(prev?.circulating ?? {}));
  const market = readData(tokenId, "market.json", MarketSchema);
  if (market && !circulating.has(today)) circulating.set(today, market.circulatingSupply);

  const balanceOf = "0x70a08231" + config.reserve.slice(2).toLowerCase().padStart(64, "0");
  const balanceAt = async (block: number | "latest") =>
    BigInt(await rpc<string>("eth_call", [{ to: config.tokenAddress, data: balanceOf }, block === "latest" ? "latest" : hex(block)]));

  let balanceNow = prev?.balanceNow ?? null;
  let newDays = 0;
  try {
    const head = await getBlock("latest");
    const cache = new Map<number, number>();
    let lo = 1;
    for (let d = measuredFrom; d <= today && Date.now() < deadline; d = addDays(d, 1)) {
      const known = days.get(d);
      if (known) {
        lo = known.block;
        continue;
      }
      // Searched from the previous day's block (interpolation, ~12 s per block).
      const block = await firstBlockAtOrAfter(dayTs(d), lo, head.number, cache);
      days.set(d, { block, balance: units(await balanceAt(block - 1), dec) });
      lo = block;
      newDays++;
    }
    balanceNow = Number(units(await balanceAt("latest"), dec));
  } catch (e) {
    recordError(tokenId, "burns", e, now);
    throw e;
  }

  let coveredThrough: string | null = null;
  for (let d = measuredFrom; d <= yesterday && days.has(d) && days.has(addDays(d, 1)); d = addDays(d, 1)) coveredThrough = d;

  const growth = (d: string) => Number(units(toRaw(days.get(addDays(d, 1))!.balance, dec) - toRaw(days.get(d)!.balance, dec), dec));
  const burnRows: BurnRow[] = [];
  const start = days.get(measuredFrom);
  if (start) burnRows.push({ date: measuredFrom, chain: config.chain, amount: Number(start.balance), type: "one_time" });
  const supplyRows: EthDayRow[] = [];
  if (coveredThrough)
    for (let d = measuredFrom; d <= coveredThrough; d = addDays(d, 1)) {
      const g = growth(d);
      burnRows.push({ date: d, chain: config.chain, amount: g, type: "programmatic" });
      // Released that day = growth of the circulating supply between two daily snapshots.
      const c0 = circulating.get(d);
      const c1 = circulating.get(addDays(d, 1));
      if (c0 !== undefined && c1 !== undefined)
        supplyRows.push({ date: d, burned: g, burnMethod: "exact", issuance: Math.max(0, c1 - c0), baseFeeDeciles: null });
    }

  const state: ReserveState = {
    updatedAt: now.toISOString(),
    measuredFrom,
    coveredThrough,
    days: Object.fromEntries([...days].sort(([a], [b]) => a.localeCompare(b))),
    circulating: Object.fromEntries([...circulating].sort(([a], [b]) => a.localeCompare(b))),
    balanceNow,
  };
  BurnsDailySchema.parse(burnRows);
  EthDailySchema.parse(supplyRows);
  ReserveStateSchema.parse(state);
  writeData(tokenId, "burns_daily.json", BurnsDailySchema, burnRows);
  writeData(tokenId, "supply_daily.json", EthDailySchema, supplyRows);
  writeData(tokenId, "reserve_state.json", ReserveStateSchema, state);
  if (coveredThrough === yesterday) markUpdated(tokenId, ["burns"], now);

  console.log(
    JSON.stringify({
      measuredFrom,
      coveredThrough,
      newDays,
      lastDay: coveredThrough ? { date: coveredThrough, accumulated: Math.round(growth(coveredThrough)) } : null,
      balanceNow: balanceNow === null ? null : Math.round(balanceNow),
      circulatingDays: circulating.size,
      balanceRows: supplyRows.length,
    }),
  );
}

main().catch((e) => {
  console.error(e instanceof Error ? e.message : e);
  process.exit(1);
});
