/**
 * Whale moves on Bitcoin. Each run reads the blocks since the last run (≈12 every 2 hours) with Alchemy's Bitcoin
 * JSON-RPC (`getblock` with verbosity 3, which includes each input's previous output: address and value; 10 CU a
 * block) and keeps every payment of at least MIN_MOVE_USD.
 *
 * Bitcoin has no single sender: a transaction spends several inputs and pays several outputs, usually with change
 * back to the sender. For each output address that is not also an input of the same transaction, the amount it
 * receives is one move, from the input address that put in the most. Change sent to a new address cannot be told
 * apart from a payment, so it shows up as a transfer. Exchange wallets come from Binance's and OKX's proof-of-reserves
 * lists. Wallet balances are not valued: plain Bitcoin RPC has no address index (Alchemy's UTXO add-on is paid).
 * Usage: npm run fetch:whales-btc
 */
import { loadEnv, optionalEnv } from "./lib/env";
import { readData, writeData } from "./lib/io";
import { evmRpc } from "./lib/evm-rpc";
import { DIR, loadExchangeLabels, prices } from "./lib/whales-evm";
import { MIN_MOVE_USD, MOVES_KEEP_DAYS, MovesSchema, WhaleStateSchema, classifyMove, isWhaleMove, type Move, type WhaleState } from "../src/lib/whales";

const CHAIN = "btc" as const;
const BTC_CMC_ID = 1; // Checked with a real CoinMarketCap quotes/latest call on 2026-12-16.
const FIRST_BLOCKS = 12;
const MAX_BLOCKS = 36;
const CONFIRMATIONS = 1;
const MAX_MOVES = 3_000;

interface Out {
  value: number;
  scriptPubKey: { address?: string; desc?: string };
}
interface Tx {
  txid: string;
  vin: { coinbase?: string; prevout?: Out }[];
  vout: (Out & { n: number })[];
}
interface Block {
  height: number;
  time: number;
  tx: Tx[];
}

/** Address of an output, normalized like the exchange lists (bech32 lower case, base58 as is). */
function addressOf(o: Out): string | null {
  const a = o.scriptPubKey.address ?? /^addr\(([^)]+)\)/.exec(o.scriptPubKey.desc ?? "")?.[1];
  if (!a) return null;
  return /^bc1/i.test(a) ? a.toLowerCase() : a;
}

async function main(): Promise<void> {
  loadEnv();
  const alchemyKey = optionalEnv("ALCHEMY_API_KEY");
  const cmcKey = optionalEnv("CMC_API_KEY");
  if (!alchemyKey) throw new Error("ALCHEMY_API_KEY is not set");
  if (!cmcKey) throw new Error("CMC_API_KEY is not set");
  const rpc = evmRpc("Alchemy", `https://bitcoin-mainnet.g.alchemy.com/v2/${alchemyKey}`, { metered: true, timeoutMs: 120_000 });
  const state: WhaleState = readData(DIR, `${CHAIN}_state.json`, WhaleStateSchema) ?? { chain: CHAIN, lastBlock: null, updatedAt: null, lastRun: null, errors: [] };
  const now = new Date();
  try {
    const price = (await prices(cmcKey, [BTC_CMC_ID])).get(BTC_CMC_ID)!;
    const minBtc = MIN_MOVE_USD / price;
    const tip = (await rpc.call<number>("getblockcount", [])) - CONFIRMATIONS;
    const from = state.lastBlock === null ? tip - FIRST_BLOCKS + 1 : state.lastBlock + 1;
    const to = Math.min(tip, from + MAX_BLOCKS - 1);
    if (to < from) {
      console.log("No new blocks");
      return;
    }
    console.log(`btc: blocks ${from}–${to} (${to - from + 1})`);
    const exchanges = loadExchangeLabels(CHAIN);

    const fresh: Move[] = [];
    let txRead = 0;
    for (let h = from; h <= to; h++) {
      const hash = await rpc.call<string>("getblockhash", [h]);
      const block = await rpc.call<Block>("getblock", [hash, 3]);
      const time = new Date(block.time * 1000).toISOString();
      for (const tx of block.tx) {
        txRead++;
        if (tx.vin.some((i) => i.coinbase)) continue;
        const ins = new Map<string, number>();
        for (const i of tx.vin) {
          const a = i.prevout ? addressOf(i.prevout) : null;
          if (a && i.prevout) ins.set(a, (ins.get(a) ?? 0) + i.prevout.value);
        }
        if (ins.size === 0) continue;
        const sender = [...ins].sort((x, y) => y[1] - x[1])[0][0];
        const fromExchange = exchanges.get(sender) ?? [...ins.keys()].map((a) => exchanges.get(a)).find(Boolean) ?? null;
        const outs = new Map<string, number>();
        for (const o of tx.vout) {
          const a = addressOf(o);
          if (a && !ins.has(a)) outs.set(a, (outs.get(a) ?? 0) + o.value);
        }
        for (const [receiver, amount] of outs) {
          if (amount < minBtc) continue;
          const toExchange = exchanges.get(receiver) ?? null;
          const move: Move = {
            id: `${tx.txid}:${receiver}`,
            chain: CHAIN,
            block: block.height,
            time,
            tx: tx.txid,
            asset: "BTC",
            amount,
            usd: amount * price,
            from: sender,
            to: receiver,
            fromExchange,
            toExchange,
            fromContract: false,
            toContract: false,
            kind: classifyMove({ from: sender, to: receiver, fromExchange, toExchange }),
          };
          if (isWhaleMove(move)) fresh.push(move);
        }
      }
    }

    const cut = new Date(now.getTime() - MOVES_KEEP_DAYS * 86400_000).toISOString();
    const byId = new Map((readData(DIR, `${CHAIN}_moves.json`, MovesSchema) ?? []).map((m) => [m.id, m]));
    for (const m of fresh) byId.set(m.id, m);
    const moves = [...byId.values()].filter((m) => m.time >= cut).sort((a, b) => b.block - a.block || b.usd - a.usd).slice(0, MAX_MOVES);
    writeData(DIR, `${CHAIN}_moves.json`, MovesSchema, moves);
    state.lastBlock = to;
    state.updatedAt = now.toISOString();
    state.lastRun = { fromBlock: from, toBlock: to, transfersRead: txRead, movesKept: fresh.length, walletsValued: 0, alchemyCu: rpc.stats.cu, publicNodeCalls: 0 };
    writeData(DIR, `${CHAIN}_state.json`, WhaleStateSchema, state);
    console.log(`Read ${txRead} transactions, kept ${fresh.length} payments ≥ $${MIN_MOVE_USD / 1e6}M. Alchemy ${rpc.stats.cu} CU.`);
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
