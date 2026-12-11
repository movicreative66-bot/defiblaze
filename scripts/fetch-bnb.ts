/**
 * BNB burns → burns_daily.json, bnb_state.json.
 *
 * - Daily: the balance of the BNB Chain burn address (0x…dEaD) at the start of each UTC day, read
 *   with Alchemy (archive state). The difference between two days is what was burned that day:
 *   10% of every gas fee (BEP-95) plus anything else sent there.
 * - Auto-Burn: on a day when the address grows by ≥ autoBurnMin, the block where it jumped is
 *   found by bisection; that block's increase is the Auto-Burn (a "one_time" row), the rest of the
 *   day stays as the real-time burn.
 * - Total: BNB started with 200M; total burned = 200M − total supply (CoinMarketCap, via
 *   market.json, so fetch-market runs first). Everything not measured day by day is one "earlier"
 *   row, so the total is always exact.
 *
 * Every run continues where the last one stopped and has a time budget (BNB_BUDGET_MIN).
 *
 * Run: npm run fetch:bnb [-- <tokenId>]
 */
import { addDays, toDay } from "../src/lib/dates";
import { BnbStateSchema, BurnsDailySchema, MarketSchema, type BnbState, type BurnRow } from "../src/lib/schemas";
import { getToken } from "../src/tokens";
import { balanceAt, blockNumber, firstBlockAtOrAfter, rpcCalls, transferTxTo } from "./lib/bsc";
import { readData, writeData } from "./lib/io";
import { markUpdated, recordError } from "./lib/meta";

const WEI = 10n ** 18n;
const dayTs = (d: string) => Date.parse(`${d}T00:00:00Z`) / 1000;

function toBnb(wei: bigint): string {
  const neg = wei < 0n;
  const a = neg ? -wei : wei;
  const frac = (a % WEI).toString().padStart(18, "0").replace(/0+$/, "");
  return `${neg ? "-" : ""}${a / WEI}${frac ? `.${frac}` : ""}`;
}
const toWei = (s: string) => {
  const [i, f = ""] = s.split(".");
  return BigInt(i) * WEI + BigInt((f + "0".repeat(18)).slice(0, 18) || "0");
};
const num = (wei: bigint) => Number(toBnb(wei));

async function main() {
  const tokenId = process.argv[2] ?? "bnb";
  const token = getToken(tokenId);
  if (!token) throw new Error(`Unknown token ${tokenId}`);
  const config = token.burn;
  if (config.indexer !== "bsc-burn-address") throw new Error(`${tokenId} is not a BNB burn-address token`);
  const now = new Date();
  const deadline = now.getTime() + Number(process.env.BNB_BUDGET_MIN ?? 10) * 60_000;
  const today = toDay(now);
  const yesterday = addDays(today, -1);

  const prev = readData(tokenId, "bnb_state.json", BnbStateSchema);
  const measuredFrom = prev?.measuredFrom ?? config.measureFrom;
  const days = new Map(Object.entries(prev?.days ?? {}));
  const autoBurns = new Map((prev?.autoBurns ?? []).map((a) => [a.date, a]));
  const minWei = BigInt(config.autoBurnMin) * WEI;
  const market = readData(tokenId, "market.json", MarketSchema);

  let burnAddressBalance: number | null = prev?.burnAddressBalance ?? null;
  let newDays = 0;
  try {
    const head = await blockNumber("latest");
    // Day starts: block and burn address balance just before it (end of the previous block).
    let lo = 1;
    for (let d = measuredFrom; d <= today && Date.now() < deadline; d = addDays(d, 1)) {
      const known = days.get(d);
      if (known) {
        lo = known.block;
        continue;
      }
      const block = await firstBlockAtOrAfter(dayTs(d), lo, head.number);
      const balance = await balanceAt(config.burnAddress, block - 1);
      days.set(d, { block, balance: toBnb(balance) });
      lo = block;
      newDays++;
    }

    // Auto-Burns: a day that grew by ≥ the threshold has one block that did it.
    for (let d = measuredFrom; d < today && Date.now() < deadline; d = addDays(d, 1)) {
      const a = days.get(d);
      const b = days.get(addDays(d, 1));
      if (!a || !b || autoBurns.has(d)) continue;
      const startWei = toWei(a.balance);
      if (toWei(b.balance) - startWei < minWei) continue;
      // Smallest block n in [a.block, b.block) with balance(n) − start ≥ threshold.
      let l = a.block;
      let h = b.block - 1;
      while (l < h) {
        const mid = Math.floor((l + h) / 2);
        if ((await balanceAt(config.burnAddress, mid)) - startWei >= minWei) h = mid;
        else l = mid + 1;
      }
      const amount = (await balanceAt(config.burnAddress, l)) - (await balanceAt(config.burnAddress, l - 1));
      autoBurns.set(d, { date: d, block: l, amount: num(amount), txHash: await transferTxTo(l, config.burnAddress) });
    }

    burnAddressBalance = num(await balanceAt(config.burnAddress, head.number));
  } catch (e) {
    recordError(tokenId, "burns", e, now);
    throw e;
  }

  // ---------- daily rows ----------
  let coveredThrough: string | null = null;
  for (let d = measuredFrom; d <= yesterday && days.has(d) && days.has(addDays(d, 1)); d = addDays(d, 1)) {
    const grew = toWei(days.get(addDays(d, 1))!.balance) - toWei(days.get(d)!.balance);
    // An Auto-Burn day is only complete once its block was found.
    if (grew >= minWei && !autoBurns.has(d)) break;
    coveredThrough = d;
  }
  const rows: BurnRow[] = [];
  let measuredWei = 0n;
  if (coveredThrough)
    for (let d = measuredFrom; d <= coveredThrough; d = addDays(d, 1)) {
      const grew = toWei(days.get(addDays(d, 1))!.balance) - toWei(days.get(d)!.balance);
      const auto = autoBurns.get(d);
      const autoWei = auto ? toWei(String(auto.amount)) : 0n;
      measuredWei += grew;
      rows.push({ date: d, chain: config.chain, amount: num(grew - autoWei), type: "programmatic" });
      if (auto) rows.push({ date: d, chain: config.chain, amount: auto.amount, type: "one_time" });
    }

  // Everything else burned since launch (earlier Auto-Burns, burns on the old Beacon Chain, …).
  const totalSupply = market?.totalSupply ?? prev?.totalSupply ?? null;
  if (totalSupply === null) throw new Error("No total supply: run fetch:market (with CMC_API_KEY) first");
  const burnedTotal = config.initialSupply - totalSupply;
  const earlier = Math.max(0, burnedTotal - num(measuredWei));
  rows.unshift({ date: measuredFrom, chain: config.chain, amount: +earlier.toFixed(4), type: "one_time" });

  const state: BnbState = {
    updatedAt: now.toISOString(),
    measuredFrom,
    coveredThrough,
    days: Object.fromEntries([...days].sort(([a], [b]) => a.localeCompare(b))),
    autoBurns: [...autoBurns.values()].filter((a) => a.date >= measuredFrom).sort((a, b) => a.date.localeCompare(b.date)),
    totalSupply,
    burnAddressBalance,
  };

  BurnsDailySchema.parse(rows);
  BnbStateSchema.parse(state);
  writeData(tokenId, "burns_daily.json", BurnsDailySchema, rows);
  writeData(tokenId, "bnb_state.json", BnbStateSchema, state);
  if (coveredThrough === yesterday) markUpdated(tokenId, ["burns"], now);

  const last = rows.filter((r) => r.type === "programmatic").at(-1);
  console.log(
    JSON.stringify({
      measuredFrom,
      coveredThrough,
      newDays,
      autoBurns: state.autoBurns.map((a) => `${a.date} ${Math.round(a.amount)}`),
      lastDay: last ? `${last.date} ${last.amount?.toFixed(2)}` : null,
      burnedTotal: Math.round(burnedTotal),
      earlier: Math.round(earlier),
      burnAddressBalance: Math.round(burnAddressBalance ?? 0),
      rpcCalls,
    }),
  );
}

main().catch((e) => {
  console.error(e instanceof Error ? e.message : e);
  process.exit(1);
});
