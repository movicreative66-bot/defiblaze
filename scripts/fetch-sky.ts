/**
 * ERC-20 bought back by the protocol into its treasury (today: SKY and the Smart Burn Engine)
 * → burns_daily.json, supply_daily.json, sky_state.json, and the `buybacks` column of
 * protocol_daily.json.
 *
 * - Bought back: every SKY transfer from the Uniswap v2 pair the flapper swaps on to the flapper's
 *   receiver (the Pause Proxy, Sky's treasury), summed per UTC day. Exact; read incrementally.
 * - Burned: every SKY transfer from the treasury to 0x0 (`burn`), per UTC day.
 * - Unlocks: CoinMarketCap's circulating supply (market.json, written just before by
 *   fetch-market), kept once per UTC day; unlocked on day d = growth until day d+1, never below 0.
 * supply_daily.json (shape of eth_daily.json: issuance = unlocked, burned = bought back) only holds
 * days with two circulating readings. Buybacks in USD = SKY bought × that day's price.
 *
 * Run: npm run fetch:sky [-- <tokenId>]
 */
import { addDays, toDay } from "../src/lib/dates";
import {
  BurnsDailySchema,
  EthDailySchema,
  MarketSchema,
  PriceDailySchema,
  ProtocolDailySchema,
  SkyStateSchema,
  type BurnRow,
  type EthDayRow,
  type SkyState,
} from "../src/lib/schemas";
import { getToken } from "../src/tokens";
import { rpc } from "./lib/eth";
import { readData, writeData } from "./lib/io";
import { markUpdated, recordError } from "./lib/meta";

interface Transfer {
  value: number | null;
  hash: string;
  metadata: { blockTimestamp: string };
}

const ZERO = "0x0000000000000000000000000000000000000000";

async function transfers(token: string, from: string, to: string, fromBlock: number, toBlock: number): Promise<Transfer[]> {
  const all: Transfer[] = [];
  let pageKey: string | undefined;
  do {
    const res = await rpc<{ transfers: Transfer[]; pageKey?: string }>("alchemy_getAssetTransfers", [
      {
        fromBlock: `0x${fromBlock.toString(16)}`,
        toBlock: `0x${toBlock.toString(16)}`,
        fromAddress: from,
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

function addPerDay(target: Record<string, number>, list: Transfer[]) {
  for (const t of list) {
    if (!t.value) continue;
    const d = toDay(new Date(t.metadata.blockTimestamp));
    target[d] = (target[d] ?? 0) + t.value;
  }
}

async function main() {
  const tokenId = process.argv[2] ?? "sky";
  const token = getToken(tokenId);
  if (!token) throw new Error(`Unknown token ${tokenId}`);
  const config = token.burn;
  if (config.indexer !== "erc20-treasury-buyback") throw new Error(`${tokenId} is not an erc20-treasury-buyback token`);
  const now = new Date();
  const today = toDay(now);
  const coveredThrough = addDays(today, -1);

  const prev = readData(tokenId, "sky_state.json", SkyStateSchema);
  const bought = { ...(prev?.bought ?? {}) };
  const burned = { ...(prev?.burned ?? {}) };
  const circulating = { ...(prev?.circulating ?? {}) };
  let scannedBlock = prev?.scannedBlock ?? config.startBlock - 1;
  let totalSupply = prev?.totalSupply ?? 0;
  let treasury = prev?.treasury ?? 0;

  const market = readData(tokenId, "market.json", MarketSchema);
  if (!circulating[today] && market && market.marketCapMethod === "cmc" && toDay(new Date(market.asOf)) === today && market.circulatingSupply > 0) {
    circulating[today] = { at: now.toISOString(), supply: market.circulatingSupply };
  }

  try {
    const head = Number(BigInt(await rpc<string>("eth_blockNumber", [])));
    const [buys, burns, supplyHex, treasuryHex] = await Promise.all([
      transfers(config.tokenAddress, config.pair, config.treasury, scannedBlock + 1, head),
      transfers(config.tokenAddress, config.treasury, ZERO, scannedBlock + 1, head),
      rpc<string>("eth_call", [{ to: config.tokenAddress, data: "0x18160ddd" }, `0x${head.toString(16)}`]),
      rpc<string>("eth_call", [
        { to: config.tokenAddress, data: `0x70a08231${config.treasury.toLowerCase().replace("0x", "").padStart(64, "0")}` },
        `0x${head.toString(16)}`,
      ]),
    ]);
    const skip = new Set(config.liquidityWithdrawals.map((h) => h.toLowerCase()));
    addPerDay(
      bought,
      buys.filter((t) => !skip.has(t.hash.toLowerCase())),
    );
    addPerDay(burned, burns);
    totalSupply = Number(BigInt(supplyHex)) / 10 ** config.decimals;
    treasury = Number(BigInt(treasuryHex)) / 10 ** config.decimals;
    scannedBlock = head;
  } catch (e) {
    recordError(tokenId, "burns", e, now);
    if (!prev) throw e;
  }

  const measuredFrom = Object.keys(bought).sort()[0] ?? coveredThrough;

  // ---------- burns_daily.json: treasury burns, every day since the first buyback ----------
  const burnRows: BurnRow[] = [];
  for (let d = measuredFrom; d <= coveredThrough; d = addDays(d, 1)) {
    burnRows.push({ date: d, chain: config.chain, amount: burned[d] ?? 0, type: "programmatic" });
  }

  // ---------- supply_daily.json: days with two circulating readings ----------
  const supplyRows: EthDayRow[] = [];
  const firstReading = Object.keys(circulating).sort()[0];
  if (firstReading) {
    for (let d = firstReading; d <= coveredThrough && circulating[addDays(d, 1)]; d = addDays(d, 1)) {
      const a = circulating[d];
      const b = circulating[addDays(d, 1)];
      supplyRows.push({ date: d, burned: bought[d] ?? 0, burnMethod: "exact", issuance: a && b ? Math.max(0, b.supply - a.supply) : null, baseFeeDeciles: null });
    }
  }

  // ---------- protocol_daily.json: buybacks in USD at that day's price ----------
  const prices = new Map((readData(tokenId, "price_daily.json", PriceDailySchema) ?? []).map((r) => [r.date, r.price]));
  const protocol = readData(tokenId, "protocol_daily.json", ProtocolDailySchema);
  if (protocol) {
    const rows = protocol.map((r) => {
      const price = prices.get(r.date);
      const usd = r.date >= measuredFrom && r.date <= coveredThrough && price != null ? (bought[r.date] ?? 0) * price : null;
      return { ...r, buybacks: usd };
    });
    writeData(tokenId, "protocol_daily.json", ProtocolDailySchema, rows);
  }

  const state: SkyState = { updatedAt: now.toISOString(), measuredFrom, coveredThrough, scannedBlock, totalSupply, treasury, bought, burned, circulating };
  writeData(tokenId, "burns_daily.json", BurnsDailySchema, burnRows);
  writeData(tokenId, "supply_daily.json", EthDailySchema, supplyRows);
  writeData(tokenId, "sky_state.json", SkyStateSchema, state);
  markUpdated(tokenId, ["burns"], now);

  const last30 = Object.entries(bought)
    .filter(([d]) => d > addDays(coveredThrough, -30) && d <= coveredThrough)
    .reduce((s, [, v]) => s + v, 0);
  console.log(
    JSON.stringify({
      measuredFrom,
      coveredThrough,
      scannedBlock,
      totalSupply: Math.round(totalSupply),
      treasury: Math.round(treasury),
      bought30d: Math.round(last30),
      boughtAll: Math.round(Object.values(bought).reduce((s, v) => s + v, 0)),
      burnedAll: Math.round(Object.values(burned).reduce((s, v) => s + v, 0)),
      supplyRows: supplyRows.length,
    }),
  );
}

main().catch((e) => {
  console.error(e instanceof Error ? e.message : e);
  process.exit(1);
});
