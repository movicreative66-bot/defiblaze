/**
 * Whale moves on Stellar (phase W7). Since protocol 23, every XLM payment also emits a `transfer` event from the
 * native asset's contract, so each run asks Alchemy's Stellar RPC (`getEvents`, 20 CU a call, up to 10,000 events a
 * call) for the `transfer` events of XLM (topic 4 = "native") in the ledgers since the last run (≈1,440 every 2 hours,
 * about 20 calls) and keeps every transfer of at least MIN_MOVE_USD. Exchange wallets: Binance's proof of reserves
 * (network XLM). Payments to a muxed account (M…) are shown as their G… account. Wallet balances are not valued.
 * Usage: npm run fetch:whales-xlm
 */
import { loadEnv, optionalEnv } from "./lib/env";
import { readData, writeData } from "./lib/io";
import { parseTransfer, scText } from "./lib/stellar";
import { XLM_CMC_ID } from "./lib/whales-chains";
import { DIR, loadExchangeLabels, prices } from "./lib/whales-evm";
import { MIN_MOVE_USD, MOVES_KEEP_DAYS, MovesSchema, WhaleStateSchema, classifyMove, isWhaleMove, type Move, type WhaleState } from "../src/lib/whales";

const CHAIN = "xlm" as const;
/** Ledgers close about every 5 seconds: 1,440 is 2 hours. */
const FIRST_LEDGERS = 1_440;
const MAX_LEDGERS = 4_320;
const PAGE = 10_000;
/** At most this many getEvents calls a run (20 CU each). */
const MAX_CALLS = 80;
const MAX_MOVES = 3_000;
const STROOPS = 1e7;

interface StellarEvent {
  ledger: number;
  ledgerClosedAt: string;
  id: string;
  txHash: string;
  topic: string[];
  value: string;
}

async function main(): Promise<void> {
  loadEnv();
  const alchemyKey = optionalEnv("ALCHEMY_API_KEY");
  const cmcKey = optionalEnv("CMC_API_KEY");
  if (!alchemyKey) throw new Error("ALCHEMY_API_KEY is not set");
  if (!cmcKey) throw new Error("CMC_API_KEY is not set");
  const url = `https://stellar-mainnet.g.alchemy.com/v2/${alchemyKey}`;
  const stats = { calls: 0, cu: 0 };

  async function call<T>(method: string, params?: unknown): Promise<T> {
    let last: unknown;
    for (let attempt = 0; attempt < 6; attempt++) {
      if (attempt > 0) await new Promise((r) => setTimeout(r, Math.min(20_000, 800 * 2 ** attempt)));
      stats.calls++;
      stats.cu += 20;
      try {
        const res = await fetch(url, {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ jsonrpc: "2.0", id: 1, method, ...(params === undefined ? {} : { params }) }),
          signal: AbortSignal.timeout(120_000),
        });
        if (res.status === 429 || res.status >= 500) {
          last = new Error(`Stellar ${method}: HTTP ${res.status}`);
          continue;
        }
        if (!res.ok) throw new Error(`Stellar ${method}: HTTP ${res.status} ${(await res.text()).slice(0, 200)}`);
        const body = (await res.json()) as { result?: T; error?: { code: number; message: string } };
        if (body.error) throw new Error(`Stellar ${method}: ${body.error.message.slice(0, 200)}`);
        return body.result as T;
      } catch (e) {
        if (e instanceof Error && !/HTTP 429|HTTP 5\d\d|fetch failed|timeout|aborted/i.test(e.message)) throw e;
        last = e;
      }
    }
    throw last instanceof Error ? last : new Error(`Stellar ${method}: failed`);
  }

  const state: WhaleState = readData(DIR, `${CHAIN}_state.json`, WhaleStateSchema) ?? { chain: CHAIN, lastBlock: null, updatedAt: null, lastRun: null, errors: [] };
  const now = new Date();
  try {
    const price = (await prices(cmcKey, [XLM_CMC_ID])).get(XLM_CMC_ID)!;
    const minXlm = MIN_MOVE_USD / price;
    const head = (await call<{ sequence: number }>("getLatestLedger")).sequence;
    const from = state.lastBlock === null ? head - FIRST_LEDGERS + 1 : Math.max(state.lastBlock + 1, head - MAX_LEDGERS + 1);
    const to = head;
    if (to < from) {
      console.log("No new ledgers");
      return;
    }
    console.log(`xlm: ledgers ${from}–${to} (${to - from + 1})`);
    const exchanges = loadExchangeLabels(CHAIN);
    const filters = [{ type: "contract", topics: [[scText("symbol", "transfer"), "*", "*", scText("string", "native")]] }];

    const fresh: Move[] = [];
    let read = 0;
    let lastLedger = from - 1;
    let cursor: string | null = null;
    for (let calls = 0; calls < MAX_CALLS; calls++) {
      const params: Record<string, unknown> = cursor ? { filters, pagination: { cursor, limit: PAGE } } : { startLedger: from, filters, pagination: { limit: PAGE } };
      const page: { events: StellarEvent[]; cursor: string } = await call("getEvents", params);
      let past = false;
      for (const e of page.events) {
        if (e.ledger > to) {
          past = true;
          break;
        }
        read++;
        lastLedger = e.ledger;
        const t = parseTransfer(e.topic, e.value);
        if (!t) continue;
        const amount = Number(t.amount) / STROOPS;
        if (amount < minXlm) continue;
        const fromExchange = exchanges.get(t.from.address) ?? null;
        const toExchange = exchanges.get(t.to.address) ?? null;
        const move: Move = {
          id: e.id,
          chain: CHAIN,
          block: e.ledger,
          time: new Date(e.ledgerClosedAt).toISOString(),
          tx: e.txHash,
          asset: "XLM",
          amount,
          usd: amount * price,
          from: t.from.address,
          to: t.to.address,
          fromExchange,
          toExchange,
          fromContract: t.from.contract,
          toContract: t.to.contract,
          kind: classifyMove({ from: t.from.address, to: t.to.address, fromExchange, toExchange }),
        };
        if (isWhaleMove(move)) fresh.push(move);
      }
      cursor = page.cursor;
      if (past || page.events.length < PAGE) {
        lastLedger = to;
        break;
      }
    }

    const cut = new Date(now.getTime() - MOVES_KEEP_DAYS * 86400_000).toISOString();
    const byId = new Map((readData(DIR, `${CHAIN}_moves.json`, MovesSchema) ?? []).map((m) => [m.id, m]));
    for (const m of fresh) byId.set(m.id, m);
    const moves = [...byId.values()].filter((m) => m.time >= cut).sort((a, b) => b.block - a.block || b.usd - a.usd).slice(0, MAX_MOVES);
    writeData(DIR, `${CHAIN}_moves.json`, MovesSchema, moves);
    // If the call limit stopped the run mid-ledger, that ledger is read again next time (moves are kept by event id).
    state.lastBlock = lastLedger === to ? to : lastLedger - 1;
    state.updatedAt = now.toISOString();
    state.lastRun = { fromBlock: from, toBlock: state.lastBlock, transfersRead: read, movesKept: fresh.length, walletsValued: 0, alchemyCu: stats.cu, publicNodeCalls: 0 };
    writeData(DIR, `${CHAIN}_state.json`, WhaleStateSchema, state);
    console.log(`Read ${read} XLM transfers, kept ${fresh.length} ≥ $${MIN_MOVE_USD / 1e6}M (${minXlm.toFixed(0)} XLM). Alchemy ${stats.calls} calls, ${stats.cu} CU.`);
  } catch (e) {
    const message = (e instanceof Error ? e.message : String(e)).split(alchemyKey).join("***");
    state.errors = [{ at: now.toISOString(), message: message.slice(0, 500) }, ...state.errors].slice(0, 20);
    writeData(DIR, `${CHAIN}_state.json`, WhaleStateSchema, state);
    throw new Error(message);
  }
}

main().catch((e) => {
  console.error(e instanceof Error ? e.message : String(e));
  process.exit(1);
});
