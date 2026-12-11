/**
 * Shared driver for index-burns (incremental) and backfill-burns (from the start block).
 * Writes burn_events.json (every attributed burn, deduplicated by id), burns_daily.json
 * (derived from the events) and indexer_state.json. Nothing is written if the run fails.
 */
import { BurnEventsSchema, BurnsDailySchema, IndexerStateSchema, type BurnEvent, type BurnRow } from "../../../src/lib/schemas";
import { toDay } from "../../../src/lib/dates";
import { getToken } from "../../../src/tokens";
import { finalizedBlock } from "../ethereum";
import { readData, writeData } from "../io";
import { markUpdated, recordError } from "../meta";
import { indexBurns } from "./erc20-transfer-to-burn";

/** Sums raw amounts exactly (bigint) and converts once per row. */
export function dailyRows(events: BurnEvent[], decimals: number): BurnRow[] {
  const sums = new Map<string, bigint>();
  for (const e of events) {
    const key = `${e.date}|${e.chain}|${e.type}`;
    sums.set(key, (sums.get(key) ?? 0n) + BigInt(e.amountRaw));
  }
  const scale = 10n ** BigInt(decimals);
  return [...sums]
    .map(([key, raw]) => {
      const [date, chain, type] = key.split("|");
      // Integer part exactly, then the fractional part with 6 decimals.
      const amount = Number(raw / scale) + Number((raw % scale) / 10n ** BigInt(Math.max(0, decimals - 6))) / 1e6;
      return { date, chain, amount, type: type as BurnRow["type"] };
    })
    .sort((a, b) => a.date.localeCompare(b.date) || a.chain.localeCompare(b.chain) || a.type.localeCompare(b.type));
}

export async function runBurnIndexer(tokenId: string, mode: "incremental" | "backfill") {
  const token = getToken(tokenId);
  if (!token) throw new Error(`Unknown token ${tokenId}`);
  const config = token.burn;
  if (config.indexer !== "erc20-transfer-to-burn") {
    throw new Error(`${tokenId} burns are read by scripts/fetch-hyperliquid.ts, not by this indexer`);
  }
  const now = new Date();
  try {
    const state = readData(tokenId, "indexer_state.json", IndexerStateSchema);
    if (mode === "incremental" && !state) throw new Error("No indexer_state.json: run `npm run backfill` first");
    const fromBlock = mode === "backfill" ? config.startBlock : state!.lastBlock + 1;
    const latest = await finalizedBlock();
    // Nothing new to read: keep the state's block, but still rebuild the derived files.
    const upToDate = fromBlock > latest.number;
    const fin = upToDate && state ? { number: state.lastBlock, timestamp: Date.parse(state.lastBlockTimestamp) / 1000 } : latest;
    const result = upToDate
      ? { events: [], unattributed: [], source: state?.lastSource ?? "none" }
      : await indexBurns(config, fromBlock, fin.number);

    const previous = mode === "backfill" ? [] : (readData(tokenId, "burn_events.json", BurnEventsSchema) ?? []);
    const byId = new Map(previous.map((e) => [e.id, e]));
    for (const e of result.events) byId.set(e.id, e);
    const events = [...byId.values()].sort((a, b) => a.block - b.block || a.id.localeCompare(b.id));

    const prevUnattributed = mode === "backfill" ? [] : (state?.unattributed ?? []);
    const unattributedById = new Map(prevUnattributed.map((u) => [u.id, u]));
    for (const u of result.unattributed) unattributedById.set(u.id, u);

    // Only fully indexed UTC days go to burns_daily.json; events of the still-open day stay in
    // burn_events.json and are added once a later run closes that day.
    const openDay = toDay(new Date(fin.timestamp * 1000));
    const rows = dailyRows(
      events.filter((e) => e.date < openDay),
      config.decimals,
    );
    const nextState = {
      network: config.network,
      lastBlock: fin.number,
      lastBlockTimestamp: new Date(fin.timestamp * 1000).toISOString(),
      updatedAt: now.toISOString(),
      lastSource: result.source,
      unattributed: [...unattributedById.values()].sort((a, b) => a.block - b.block),
    };

    // Validate all three before writing any of them.
    BurnEventsSchema.parse(events);
    BurnsDailySchema.parse(rows);
    IndexerStateSchema.parse(nextState);
    writeData(tokenId, "burn_events.json", BurnEventsSchema, events);
    writeData(tokenId, "burns_daily.json", BurnsDailySchema, rows);
    writeData(tokenId, "indexer_state.json", IndexerStateSchema, nextState);
    markUpdated(tokenId, ["burns"], now);

    console.log(
      JSON.stringify({
        mode,
        source: result.source,
        blocks: [fromBlock, fin.number],
        newEvents: result.events.length,
        newUnattributed: result.unattributed.length,
        totalEvents: events.length,
      }),
    );
  } catch (e) {
    recordError(tokenId, "burns", e, now);
    throw e;
  }
}
