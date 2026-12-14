/**
 * SPL token with a fixed supply and a buyback trust (today: JUP and the Litterbox Trust)
 * → jup_state.json, burns_daily.json, supply_daily.json.
 *
 * Once per UTC day (the first run of the day keeps its reading):
 * - getTokenSupply(mint): the mint has no mint authority, so the supply only goes down; what is
 *   missing from the initial supply was burned;
 * - getTokenAccountsByOwner(trust, mint): the trust's balance (JUP bought and kept);
 * - circulating supply from market.json (CoinMarketCap, written by fetch-market just before).
 * Between two consecutive readings: burned = supply drop, bought back = trust growth + burned,
 * unlocked = circulating growth (never below 0). Rows go into supply_daily.json in the shape of
 * eth_daily.json (issuance = unlocked, burned = bought back) for the "Buybacks vs unlocks" box.
 *
 * Run: npm run fetch:jup [-- <tokenId>]
 */
import { addDays, toDay } from "../src/lib/dates";
import { BurnsDailySchema, EthDailySchema, JupStateSchema, MarketSchema, TrustDailySchema, type BurnRow, type EthDayRow, type JupState } from "../src/lib/schemas";
import { getToken } from "../src/tokens";
import { readData, writeData } from "./lib/io";
import { markUpdated, recordError } from "./lib/meta";
import { pickRpc } from "./lib/solana";

interface TokenAmount {
  amount: string;
  decimals: number;
}
const tokens = (a: TokenAmount) => Number(a.amount) / 10 ** a.decimals;

async function main() {
  const tokenId = process.argv[2] ?? "jup";
  const token = getToken(tokenId);
  if (!token) throw new Error(`Unknown token ${tokenId}`);
  const config = token.burn;
  if (config.indexer !== "spl-buyback-trust") throw new Error(`${tokenId} is not a buyback-trust token`);
  const now = new Date();
  const today = toDay(now);

  const prev = readData(tokenId, "jup_state.json", JupStateSchema);
  const snapshots = { ...(prev?.snapshots ?? {}) };

  if (!snapshots[today]) {
    try {
      const rpc = await pickRpc();
      const [supply, accounts] = await Promise.all([
        rpc.call<{ value: TokenAmount }>("getTokenSupply", [config.mint]),
        rpc.call<{ value: { account: { data: { parsed: { info: { tokenAmount: TokenAmount } } } } }[] }>("getTokenAccountsByOwner", [
          config.trust,
          { mint: config.mint },
          { encoding: "jsonParsed" },
        ]),
      ]);
      const market = readData(tokenId, "market.json", MarketSchema);
      // Only a market snapshot from today counts (fetch-market runs right before).
      const circulating = market && toDay(new Date(market.asOf)) === today && market.marketCapMethod === "cmc" ? market.circulatingSupply : null;
      snapshots[today] = {
        at: now.toISOString(),
        supply: tokens(supply.value),
        trust: accounts.value.reduce((s, a) => s + tokens(a.account.data.parsed.info.tokenAmount), 0),
        circulating,
      };
    } catch (e) {
      recordError(tokenId, "burns", e, now);
      if (Object.keys(snapshots).length === 0) throw e;
    }
  }

  const days = Object.keys(snapshots).sort();
  const measuredFrom = days[0];
  const first = snapshots[measuredFrom];

  // ---------- rows between consecutive daily readings ----------
  const burnRows: BurnRow[] = [{ date: addDays(measuredFrom, -1), chain: config.chain, amount: config.initialSupply - first.supply, type: "one_time" }];
  const supplyRows: EthDayRow[] = [];
  let coveredThrough: string | null = null;
  for (let d = measuredFrom; snapshots[addDays(d, 1)]; d = addDays(d, 1)) {
    const a = snapshots[d];
    const b = snapshots[addDays(d, 1)];
    const burned = Math.max(0, a.supply - b.supply);
    const bought = Math.max(0, b.trust - a.trust + burned);
    const unlocked = a.circulating != null && b.circulating != null ? Math.max(0, b.circulating - a.circulating) : null;
    burnRows.push({ date: d, chain: config.chain, amount: burned, type: "programmatic" });
    supplyRows.push({ date: d, burned: bought, burnMethod: "exact", issuance: unlocked, baseFeeDeciles: null });
    coveredThrough = d;
  }

  const state: JupState = { updatedAt: now.toISOString(), measuredFrom, coveredThrough, snapshots };
  BurnsDailySchema.parse(burnRows);
  EthDailySchema.parse(supplyRows);
  JupStateSchema.parse(state);
  writeData(tokenId, "burns_daily.json", BurnsDailySchema, burnRows);
  writeData(tokenId, "supply_daily.json", EthDailySchema, supplyRows);
  writeData(tokenId, "jup_state.json", JupStateSchema, state);
  // trust_daily.json (history from scripts/backfill-jup-trust.ts): today's reading of the trust.
  const trustDaily = readData(tokenId, "trust_daily.json", TrustDailySchema);
  if (trustDaily && snapshots[today]) {
    const rows = trustDaily.filter((r) => r.date !== today);
    rows.push({ date: today, trust: snapshots[today].trust });
    writeData(tokenId, "trust_daily.json", TrustDailySchema, rows.sort((a, b) => a.date.localeCompare(b.date)));
  }
  if (snapshots[today]) markUpdated(tokenId, ["burns"], now);

  console.log(
    JSON.stringify({
      measuredFrom,
      coveredThrough,
      today: snapshots[today] ?? null,
      burnedBefore: Math.round(config.initialSupply - first.supply),
      days: days.length,
    }),
  );
}

main().catch((e) => {
  console.error(e instanceof Error ? e.message : e);
  process.exit(1);
});
