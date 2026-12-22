/**
 * ERC-20 minted now and then and bought back once a month (today: SYRUP, Maple Finance)
 * → syrup_state.json, burns_daily.json and supply_daily.json.
 *
 * - Minted: every SYRUP transfer from 0x0 after the genesis day, summed per UTC day, net of burns
 *   the same day (2025-07-03: 76.1M unmigrated MPL-side SYRUP burned and minted again to Maple).
 *   Exact; read incrementally with Alchemy.
 * - Burned: every SYRUP transfer to 0x0 after genesis. burns_daily.json holds real burns only,
 *   which are none so far: buybacks are kept, not burned.
 * - Buybacks: the "SYRUP token buybacks by month" table on maple.finance/transparency/syrup
 *   (server-rendered HTML: month, USD amount, SYRUP acquired, average price). If the page cannot
 *   be read, the last table is kept.
 * supply_daily.json (shape of eth_daily.json): issuance = net minted, burned = 0, every day since
 * genesis.
 *
 * Run: npm run fetch:syrup [-- <tokenId>]
 */
import { addDays, toDay } from "../src/lib/dates";
import {
  BurnsDailySchema,
  EthDailySchema,
  SyrupStateSchema,
  type BurnRow,
  type EthDayRow,
  type MonthlyBuybackRow,
  type SyrupState,
} from "../src/lib/schemas";
import { getToken } from "../src/tokens";
import { rpc } from "./lib/eth";
import { readData, writeData } from "./lib/io";
import { markUpdated, recordError } from "./lib/meta";

interface Transfer {
  value: number | null;
  metadata: { blockTimestamp: string };
}

const ZERO = "0x0000000000000000000000000000000000000000";
const MONTHS: Record<string, string> = { Jan: "01", Feb: "02", Mar: "03", Apr: "04", May: "05", Jun: "06", Jul: "07", Aug: "08", Sep: "09", Oct: "10", Nov: "11", Dec: "12" };

async function transfers(token: string, dir: { fromAddress?: string; toAddress?: string }, fromBlock: number, toBlock: number): Promise<Transfer[]> {
  const all: Transfer[] = [];
  let pageKey: string | undefined;
  do {
    const res = await rpc<{ transfers: Transfer[]; pageKey?: string }>("alchemy_getAssetTransfers", [
      {
        fromBlock: `0x${fromBlock.toString(16)}`,
        toBlock: `0x${toBlock.toString(16)}`,
        ...dir,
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

const num = (s: string) => Number(s.replace(/[$,\s]/g, ""));
const text = (html: string) => html.replace(/<[^>]+>/g, " ").replace(/&nbsp;/g, " ").replace(/\s+/g, " ").trim();

/** The official monthly buyback table and the "Held by Maple" figure. */
export function parseBuybackPage(html: string): { rows: MonthlyBuybackRow[]; held: number | null } {
  const rows: MonthlyBuybackRow[] = [];
  for (const tr of html.matchAll(/<tr[^>]*>([\s\S]*?)<\/tr>/g)) {
    const cells = [...tr[1].matchAll(/<t[hd][^>]*>([\s\S]*?)<\/t[hd]>/g)].map((c) => text(c[1]));
    if (cells.length !== 4) continue;
    const m = /^([A-Z][a-z]{2}) (\d{4})$/.exec(cells[0]);
    if (!m || !MONTHS[m[1]]) continue;
    const [usd, tokens, avgPrice] = cells.slice(1).map(num);
    if (![usd, tokens, avgPrice].every((v) => Number.isFinite(v) && v >= 0)) continue;
    rows.push({ month: `${m[2]}-${MONTHS[m[1]]}`, usd, tokens, avgPrice });
  }
  const plain = text(html.replace(/<script[\s\S]*?<\/script>|<style[\s\S]*?<\/style>/g, ""));
  const h = /Held by Maple.*?([\d.]+)\s*([MB])\s*SYRUP/.exec(plain);
  const held = h ? Number(h[1]) * (h[2] === "B" ? 1e9 : 1e6) : null;
  return { rows, held };
}

async function main() {
  const tokenId = process.argv[2] ?? "syrup";
  const token = getToken(tokenId);
  if (!token) throw new Error(`Unknown token ${tokenId}`);
  const config = token.burn;
  if (config.indexer !== "erc20-monthly-buyback") throw new Error(`${tokenId} is not an erc20-monthly-buyback token`);
  const now = new Date();
  const coveredThrough = addDays(toDay(now), -1);

  const prev = readData(tokenId, "syrup_state.json", SyrupStateSchema);
  const mintedRaw: Record<string, number> = {};
  const minted = { ...(prev?.minted ?? {}) };
  const burned = { ...(prev?.burned ?? {}) };
  let scannedBlock = prev?.scannedBlock ?? config.startBlock - 1;
  let totalSupply = prev?.totalSupply ?? 0;
  let buybacks = prev?.buybacks ?? [];
  let buybacksReadAt = prev?.buybacksReadAt ?? null;
  let heldByProtocol = prev?.heldByProtocol ?? null;

  try {
    const head = Number(BigInt(await rpc<string>("eth_blockNumber", [])));
    const [mints, burns, supplyHex] = await Promise.all([
      transfers(config.tokenAddress, { fromAddress: ZERO }, scannedBlock + 1, head),
      transfers(config.tokenAddress, { toAddress: ZERO }, scannedBlock + 1, head),
      rpc<string>("eth_call", [{ to: config.tokenAddress, data: "0x18160ddd" }, `0x${head.toString(16)}`]),
    ]);
    const dayBurn: Record<string, number> = {};
    for (const t of mints) {
      const d = toDay(new Date(t.metadata.blockTimestamp));
      if (t.value && d > config.genesisThrough) mintedRaw[d] = (mintedRaw[d] ?? 0) + t.value;
    }
    for (const t of burns) {
      const d = toDay(new Date(t.metadata.blockTimestamp));
      if (t.value && d > config.genesisThrough) dayBurn[d] = (dayBurn[d] ?? 0) + t.value;
    }
    // A burn and a mint on the same day are a re-allocation, not new supply and not a burn.
    for (const d of new Set([...Object.keys(mintedRaw), ...Object.keys(dayBurn)])) {
      const net = (mintedRaw[d] ?? 0) - (dayBurn[d] ?? 0);
      if (net > 0) minted[d] = (minted[d] ?? 0) + net;
      else if (net < 0) burned[d] = (burned[d] ?? 0) - net;
    }
    totalSupply = Number(BigInt(supplyHex)) / 10 ** config.decimals;
    scannedBlock = head;
  } catch (e) {
    recordError(tokenId, "burns", e, now);
    if (!prev) throw e;
  }

  try {
    const res = await fetch(config.buybacksUrl, { headers: { "User-Agent": "Mozilla/5.0 (compatible; DefiBlaze/1.0)" } });
    if (!res.ok) throw new Error(`${config.buybacksUrl}: HTTP ${res.status}`);
    const { rows, held } = parseBuybackPage(await res.text());
    // Never replace the table with a smaller one (a redesign or a partial page).
    if (rows.length === 0 || rows.length < buybacks.length) throw new Error(`buyback table: ${rows.length} rows (had ${buybacks.length})`);
    buybacks = rows.sort((a, b) => b.month.localeCompare(a.month));
    buybacksReadAt = now.toISOString();
    if (held != null) heldByProtocol = held;
  } catch (e) {
    recordError(tokenId, "protocol", e, now);
    if (buybacks.length === 0) throw e;
  }

  // ---------- burns_daily.json: real burns (none so far), every day since genesis ----------
  const first = addDays(config.genesisThrough, 1);
  const burnRows: BurnRow[] = [];
  const supplyRows: EthDayRow[] = [];
  for (let d = first; d <= coveredThrough; d = addDays(d, 1)) {
    burnRows.push({ date: d, chain: config.chain, amount: burned[d] ?? 0, type: "programmatic" });
    supplyRows.push({ date: d, burned: burned[d] ?? 0, burnMethod: "exact", issuance: minted[d] ?? 0, baseFeeDeciles: null });
  }

  const state: SyrupState = { updatedAt: now.toISOString(), scannedBlock, totalSupply, minted, burned, buybacks, buybacksReadAt, heldByProtocol };
  writeData(tokenId, "burns_daily.json", BurnsDailySchema, burnRows);
  writeData(tokenId, "supply_daily.json", EthDailySchema, supplyRows);
  writeData(tokenId, "syrup_state.json", SyrupStateSchema, state);
  markUpdated(tokenId, ["burns"], now);

  console.log(
    JSON.stringify({
      scannedBlock,
      totalSupply: Math.round(totalSupply),
      mintedAll: Math.round(Object.values(minted).reduce((s, v) => s + v, 0)),
      burnedAll: Math.round(Object.values(burned).reduce((s, v) => s + v, 0)),
      months: buybacks.length,
      lastMonth: buybacks[0],
      heldByProtocol,
    }),
  );
}

if (process.argv[1]?.includes("fetch-syrup")) {
  main().catch((e) => {
    console.error(e instanceof Error ? e.message : e);
    process.exit(1);
  });
}
