/**
 * BEP-20 token with a fixed supply burned by sending it to a burn address (today: ASTER)
 * → burns_daily.json, supply_daily.json, aster_state.json.
 *
 * - Burns: every transfer of the token to the burn address (alchemy_getAssetTransfers, whole
 *   history every run; a few hundred transfers), summed per UTC day. Exact.
 * - Unlocks: CoinMarketCap's circulating supply from market.json (written by fetch-market just
 *   before), kept once per UTC day; unlocked on day d = circulating(d+1) − circulating(d), never
 *   below 0. There is no free unlock history, so this side starts on the first reading.
 * supply_daily.json follows eth_daily.json (issuance = unlocked, burned = burned) and only holds
 * days with both readings, for the "Burns vs unlocks" box.
 *
 * Run: npm run fetch:aster [-- <tokenId>]
 */
import { addDays, toDay } from "../src/lib/dates";
import { AsterStateSchema, BurnsDailySchema, EthDailySchema, MarketSchema, type AsterState, type BurnRow, type EthDayRow } from "../src/lib/schemas";
import { getToken } from "../src/tokens";
import { rpc } from "./lib/bsc";
import { readData, writeData } from "./lib/io";
import { markUpdated, recordError } from "./lib/meta";

interface Transfer {
  value: number | null;
  hash: string;
  metadata: { blockTimestamp: string };
}

async function burnTransfers(token: string, to: string): Promise<Transfer[]> {
  const all: Transfer[] = [];
  let pageKey: string | undefined;
  do {
    const res = await rpc<{ transfers: Transfer[]; pageKey?: string }>("alchemy_getAssetTransfers", [
      {
        fromBlock: "0x0",
        toBlock: "latest",
        toAddress: to,
        contractAddresses: [token],
        category: ["erc20"],
        withMetadata: true,
        excludeZeroValue: true,
        maxCount: "0x3e8",
        order: "asc",
        ...(pageKey ? { pageKey } : {}),
      },
    ]);
    all.push(...res.transfers);
    pageKey = res.pageKey;
  } while (pageKey);
  return all;
}

/** Smallest transfer shown as "last burn" (ASTER). */
const LAST_BURN_MIN = 1_000;

async function main() {
  const tokenId = process.argv[2] ?? "aster";
  const token = getToken(tokenId);
  if (!token) throw new Error(`Unknown token ${tokenId}`);
  const config = token.burn;
  if (config.indexer !== "bep20-burn-address") throw new Error(`${tokenId} is not a bep20-burn-address token`);
  const now = new Date();
  const today = toDay(now);
  const coveredThrough = addDays(today, -1);

  const prev = readData(tokenId, "aster_state.json", AsterStateSchema);
  const circulating = { ...(prev?.circulating ?? {}) };
  const market = readData(tokenId, "market.json", MarketSchema);
  // Only a CoinMarketCap snapshot from today counts (fetch-market runs right before).
  if (!circulating[today] && market && market.marketCapMethod === "cmc" && toDay(new Date(market.asOf)) === today && market.circulatingSupply > 0) {
    circulating[today] = { at: now.toISOString(), supply: market.circulatingSupply };
  }

  let transfers: Transfer[];
  try {
    transfers = await burnTransfers(config.tokenAddress, config.burnAddress);
  } catch (e) {
    recordError(tokenId, "burns", e, now);
    throw e;
  }
  if (transfers.length === 0) throw new Error("No burn transfers found");

  const perDay = new Map<string, number>();
  for (const t of transfers) {
    const d = toDay(new Date(t.metadata.blockTimestamp));
    if (d > coveredThrough || !t.value) continue;
    perDay.set(d, (perDay.get(d) ?? 0) + t.value);
  }
  const measuredFrom = toDay(new Date(transfers[0].metadata.blockTimestamp));

  // ---------- burns_daily.json: every day from the first burn through yesterday ----------
  const burnRows: BurnRow[] = [];
  for (let d = measuredFrom; d <= coveredThrough; d = addDays(d, 1)) {
    burnRows.push({ date: d, chain: config.chain, amount: perDay.get(d) ?? 0, type: "programmatic" });
  }

  // ---------- supply_daily.json: days with two circulating readings ----------
  const supplyRows: EthDayRow[] = [];
  const firstReading = Object.keys(circulating).sort()[0];
  if (firstReading) {
    for (let d = firstReading; d <= coveredThrough && circulating[addDays(d, 1)]; d = addDays(d, 1)) {
      const a = circulating[d];
      const b = circulating[addDays(d, 1)];
      const unlocked = a && b ? Math.max(0, b.supply - a.supply) : null;
      supplyRows.push({ date: d, burned: perDay.get(d) ?? 0, burnMethod: "exact", issuance: unlocked, baseFeeDeciles: null });
    }
  }

  const counted = transfers.filter((t) => t.value && toDay(new Date(t.metadata.blockTimestamp)) <= coveredThrough);
  // Last real burn: dust transfers (tests, rounding leftovers) are left out.
  const last = counted.filter((t) => (t.value ?? 0) >= LAST_BURN_MIN).at(-1);
  const state: AsterState = {
    updatedAt: now.toISOString(),
    measuredFrom,
    coveredThrough,
    burnedTotal: counted.reduce((s, t) => s + (t.value ?? 0), 0),
    lastBurn: last ? { date: toDay(new Date(last.metadata.blockTimestamp)), amount: last.value ?? 0, txHash: last.hash } : null,
    circulating,
  };
  writeData(tokenId, "burns_daily.json", BurnsDailySchema, burnRows);
  writeData(tokenId, "supply_daily.json", EthDailySchema, supplyRows);
  writeData(tokenId, "aster_state.json", AsterStateSchema, state);
  markUpdated(tokenId, ["burns"], now);

  console.log(
    JSON.stringify({
      measuredFrom,
      coveredThrough,
      transfers: transfers.length,
      burnedTotal: Math.round(state.burnedTotal),
      lastBurn: state.lastBurn,
      circulatingDays: Object.keys(circulating).length,
      supplyRows: supplyRows.length,
    }),
  );
}

main().catch((e) => {
  console.error(e instanceof Error ? e.message : e);
  process.exit(1);
});
