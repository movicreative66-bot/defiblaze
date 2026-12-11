/**
 * BNB Smart Chain JSON-RPC through Alchemy (ALCHEMY_API_KEY, network "BNB Smart Chain Mainnet"
 * enabled in the Alchemy app). Alchemy serves past state (archive), which the public BNB Chain
 * endpoints do not ("missing trie node"). Methods: eth_blockNumber, eth_getBlockByNumber,
 * eth_getBalance. Costs: docs/DATA_SOURCES.md.
 */
import { optionalEnv } from "./env";

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

function key(): string {
  const k = optionalEnv("ALCHEMY_API_KEY");
  if (!k) throw new Error("ALCHEMY_API_KEY is not set");
  return k;
}

export let rpcCalls = 0;

export async function rpc<T>(method: string, params: unknown[]): Promise<T> {
  let last: unknown;
  for (let attempt = 0; attempt < 8; attempt++) {
    if (attempt > 0) await sleep(Math.min(20_000, 700 * 2 ** attempt));
    try {
      rpcCalls++;
      // Never log the URL: it contains the API key.
      const res = await fetch(`https://bnb-mainnet.g.alchemy.com/v2/${key()}`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ jsonrpc: "2.0", id: 1, method, params }),
        signal: AbortSignal.timeout(60_000),
      });
      if (res.status === 429 || res.status >= 500) {
        last = new Error(`Alchemy BNB ${method}: HTTP ${res.status}`);
        continue;
      }
      if (!res.ok) throw new Error(`Alchemy BNB ${method}: HTTP ${res.status}`);
      const body = (await res.json()) as { result?: T; error?: { code: number; message: string } };
      if (body.error) {
        if (body.error.code === 429) {
          last = new Error(`Alchemy BNB ${method}: rate limited`);
          continue;
        }
        throw new Error(`Alchemy BNB ${method}: ${body.error.message}`);
      }
      return body.result as T;
    } catch (e) {
      if (e instanceof Error && !/fetch failed|timeout|aborted/i.test(e.message)) throw e;
      last = e;
    }
  }
  throw last instanceof Error ? last : new Error(`Alchemy BNB ${method}: failed`);
}

const hex = (n: number) => "0x" + n.toString(16);

export async function blockNumber(tag: "latest" | "finalized" = "latest"): Promise<{ number: number; timestamp: number }> {
  const b = await rpc<{ number: string; timestamp: string }>("eth_getBlockByNumber", [tag, false]);
  return { number: parseInt(b.number, 16), timestamp: parseInt(b.timestamp, 16) };
}

const tsCache = new Map<number, number>();
export async function blockTimestamp(n: number): Promise<number> {
  const hit = tsCache.get(n);
  if (hit !== undefined) return hit;
  const b = await rpc<{ timestamp: string }>("eth_getBlockByNumber", [hex(n), false]);
  const ts = parseInt(b.timestamp, 16);
  tsCache.set(n, ts);
  return ts;
}

/** First block with timestamp ≥ ts, in [lo, hi] (interpolation, then bisection). */
export async function firstBlockAtOrAfter(ts: number, lo: number, hi: number): Promise<number> {
  let loTs = await blockTimestamp(lo);
  let hiTs = await blockTimestamp(hi);
  if (loTs >= ts) return lo;
  if (hiTs < ts) throw new Error(`Block search: ${ts} is after block ${hi}`);
  // Invariant: ts(lo) < ts ≤ ts(hi).
  let step = 0;
  while (hi - lo > 1) {
    let mid: number;
    if (step++ % 2 === 0 && hiTs > loTs) {
      mid = lo + Math.round(((ts - loTs) / (hiTs - loTs)) * (hi - lo));
      mid = Math.min(hi - 1, Math.max(lo + 1, mid));
    } else mid = Math.floor((lo + hi) / 2);
    const t = await blockTimestamp(mid);
    if (t < ts) [lo, loTs] = [mid, t];
    else [hi, hiTs] = [mid, t];
  }
  return hi;
}

/** Balance in wei at the end of block n. */
export async function balanceAt(address: string, n: number): Promise<bigint> {
  return BigInt(await rpc<string>("eth_getBalance", [address, hex(n)]));
}

/** Hash of the transaction in block n that sends BNB straight to `to`, if any (largest one). */
export async function transferTxTo(n: number, to: string): Promise<string | null> {
  const b = await rpc<{ transactions: { hash: string; to: string | null; value: string }[] }>("eth_getBlockByNumber", [hex(n), true]);
  let best: { hash: string; value: bigint } | null = null;
  for (const tx of b.transactions) {
    if (tx.to?.toLowerCase() !== to.toLowerCase()) continue;
    const v = BigInt(tx.value);
    if (!best || v > best.value) best = { hash: tx.hash, value: v };
  }
  return best?.hash ?? null;
}
