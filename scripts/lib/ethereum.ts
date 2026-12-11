/**
 * Reading burn transfers on Ethereum.
 *
 * Primary: Alchemy (ALCHEMY_API_KEY). Burn transfers come from the Transfers API
 * (`alchemy_getAssetTransfers`), which reads the token's Transfer events. The Free plan limits
 * `eth_getLogs` to 10 blocks per call, which would make a backfill cost ~250,000 calls; the
 * Transfers API returns up to 1,000 transfers per call. Receipts (for attribution) and the
 * finalized block come from the regular JSON-RPC through viem.
 * Fallback: Blockscout's Etherscan-compatible `getLogs` (BLOCKSCOUT_API_KEY optional).
 *
 * Every request is bounded (block chunks / pages), with retries and exponential backoff.
 */
import { createPublicClient, http, type Hex, type Log, type PublicClient } from "viem";
import { mainnet } from "viem/chains";
import { z } from "zod";
import type { Address } from "../../src/tokens/types";
import { optionalEnv } from "./env";
import { fetchJson } from "./http";

export interface BurnTransfer {
  /** `<txHash>:<logIndex>` */
  id: string;
  txHash: Hex;
  logIndex: number;
  block: number;
  /** Unix seconds. */
  timestamp: number;
  from: Address;
  amountRaw: bigint;
}

const TRANSFER_TOPIC = "0xddf252ad1be2c89b69c2b068fc378daa952ba7f163c4a11628f55a4df523b3ef";
const CHUNK_BLOCKS = 250_000;

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

async function withRetry<T>(label: string, fn: () => Promise<T>, retries = 4): Promise<T> {
  let last: unknown;
  for (let i = 0; i <= retries; i++) {
    if (i > 0) await sleep(Math.min(30_000, 1_000 * 2 ** i));
    try {
      return await fn();
    } catch (e) {
      last = e;
    }
  }
  throw new Error(`${label}: ${last instanceof Error ? last.message.split("\n")[0] : String(last)}`);
}

function alchemyUrl(): string {
  const key = optionalEnv("ALCHEMY_API_KEY");
  if (!key) throw new Error("ALCHEMY_API_KEY is not set (.env.local or CI secret)");
  return `https://eth-mainnet.g.alchemy.com/v2/${key}`;
}

let client: PublicClient | null = null;
export function ethClient(): PublicClient {
  client ??= createPublicClient({ chain: mainnet, transport: http(alchemyUrl(), { retryCount: 4, timeout: 60_000 }) });
  return client;
}

/** Latest finalized block: indexing stops there, so reorgs can never change indexed data. */
export async function finalizedBlock(): Promise<{ number: number; timestamp: number }> {
  const b = await withRetry("finalized block", () => ethClient().getBlock({ blockTag: "finalized" }));
  return { number: Number(b.number), timestamp: Number(b.timestamp) };
}

export async function receiptLogs(txHash: Hex): Promise<Log[]> {
  const r = await withRetry(`receipt ${txHash}`, () => ethClient().getTransactionReceipt({ hash: txHash }));
  return r.logs;
}

// ---------- Alchemy Transfers API ----------
const AlchemyTransfersSchema = z.object({
  transfers: z.array(
    z.object({
      uniqueId: z.string(),
      hash: z.string(),
      blockNum: z.string(),
      from: z.string(),
      rawContract: z.object({ value: z.string().nullable(), address: z.string().nullable() }),
      metadata: z.object({ blockTimestamp: z.string() }),
    }),
  ),
  pageKey: z.string().optional(),
});

async function alchemyTransfers(token: Address, to: Address, fromBlock: number, toBlock: number): Promise<BurnTransfer[]> {
  const out: BurnTransfer[] = [];
  let pageKey: string | undefined;
  do {
    const params = {
      fromBlock: `0x${fromBlock.toString(16)}`,
      toBlock: `0x${toBlock.toString(16)}`,
      toAddress: to,
      contractAddresses: [token],
      category: ["erc20"],
      withMetadata: true,
      excludeZeroValue: true,
      maxCount: "0x3e8",
      order: "asc",
      ...(pageKey ? { pageKey } : {}),
    };
    const res = await fetchJson(alchemyUrl(), z.object({ result: AlchemyTransfersSchema }), {
      label: "Alchemy getAssetTransfers",
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "alchemy_getAssetTransfers", params: [params] }),
      timeoutMs: 90_000,
    });
    for (const t of res.result.transfers) {
      if (t.rawContract.address?.toLowerCase() !== token.toLowerCase() || !t.rawContract.value) continue;
      const logIndex = Number(t.uniqueId.split(":log:")[1]);
      if (!Number.isInteger(logIndex)) throw new Error(`Alchemy: unexpected uniqueId ${t.uniqueId}`);
      out.push({
        id: `${t.hash.toLowerCase()}:${logIndex}`,
        txHash: t.hash.toLowerCase() as Hex,
        logIndex,
        block: parseInt(t.blockNum, 16),
        timestamp: Math.floor(Date.parse(t.metadata.blockTimestamp) / 1000),
        from: t.from.toLowerCase() as Address,
        amountRaw: BigInt(t.rawContract.value),
      });
    }
    pageKey = res.result.pageKey;
  } while (pageKey);
  return out;
}

// ---------- Blockscout fallback ----------
const BlockscoutLogsSchema = z.object({
  message: z.string().optional(),
  result: z
    .array(
      z.object({
        blockNumber: z.string(),
        timeStamp: z.string(),
        transactionHash: z.string(),
        logIndex: z.string(),
        topics: z.array(z.string().nullable()),
        data: z.string(),
      }),
    )
    .nullable(),
});

const pad32 = (a: string) => `0x${a.toLowerCase().replace(/^0x/, "").padStart(64, "0")}`;
const hexOrDec = (v: string) => (v.startsWith("0x") ? parseInt(v, 16) : Number(v));

async function blockscoutTransfers(token: Address, to: Address, fromBlock: number, toBlock: number): Promise<BurnTransfer[]> {
  const key = optionalEnv("BLOCKSCOUT_API_KEY");
  const base = key
    ? `https://api.blockscout.com/v2/api?chain_id=1&apikey=${encodeURIComponent(key)}&`
    : "https://eth.blockscout.com/api?";
  const seen = new Map<string, BurnTransfer>();
  let from = fromBlock;
  for (;;) {
    const url =
      `${base}module=logs&action=getLogs&fromBlock=${from}&toBlock=${toBlock}&address=${token}` +
      `&topic0=${TRANSFER_TOPIC}&topic2=${pad32(to)}&topic0_2_opr=and`;
    await sleep(1_500); // stay well under the per-second limits
    const res = await fetchJson(url, BlockscoutLogsSchema, { label: "Blockscout getLogs", timeoutMs: 90_000 });
    const logs = res.result ?? [];
    if (res.result === null && !/no logs/i.test(res.message ?? "")) throw new Error(`Blockscout: ${res.message ?? "no result"}`);
    let added = 0;
    for (const l of logs) {
      const logIndex = hexOrDec(l.logIndex);
      const id = `${l.transactionHash.toLowerCase()}:${logIndex}`;
      if (seen.has(id)) continue;
      added++;
      seen.set(id, {
        id,
        txHash: l.transactionHash.toLowerCase() as Hex,
        logIndex,
        block: hexOrDec(l.blockNumber),
        timestamp: hexOrDec(l.timeStamp),
        from: `0x${(l.topics[1] ?? "").slice(26)}`.toLowerCase() as Address,
        amountRaw: BigInt(l.data),
      });
    }
    // Pages hold up to 1,000 logs: re-read from the last block until a short page.
    if (logs.length < 1000 || added === 0) break;
    from = hexOrDec(logs[logs.length - 1].blockNumber);
  }
  return [...seen.values()];
}

/**
 * Burn transfers of `token` to `burnAddress` in [fromBlock, toBlock], sorted by block and log
 * index. Tries Alchemy, then Blockscout. Returns the source that answered.
 */
export async function burnTransfers(token: Address, burnAddress: Address, fromBlock: number, toBlock: number) {
  const run = async (fetchChunk: typeof alchemyTransfers) => {
    const all: BurnTransfer[] = [];
    for (let a = fromBlock; a <= toBlock; a += CHUNK_BLOCKS) {
      const b = Math.min(a + CHUNK_BLOCKS - 1, toBlock);
      all.push(...(await withRetry(`transfers ${a}-${b}`, () => fetchChunk(token, burnAddress, a, b), 3)));
    }
    return all.sort((x, y) => x.block - y.block || x.logIndex - y.logIndex);
  };
  try {
    return { source: "alchemy", transfers: await run(alchemyTransfers) };
  } catch (primary) {
    console.warn(`Alchemy failed (${(primary as Error).message}); falling back to Blockscout`);
    return { source: "blockscout", transfers: await run(blockscoutTransfers) };
  }
}
