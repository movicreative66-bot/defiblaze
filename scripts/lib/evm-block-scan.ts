/**
 * Native-coin moves read from full blocks on a free node (PublicNode), for chains where native transfers have no
 * log and Alchemy's transfer index would cost too much (BNB Chain, phase W7). Blocks are asked for in JSON-RPC
 * batches, a few at a time, in order: the scan stops at a time limit and returns the last block it fully read, so
 * the next run carries on from there. "Too many requests" answers are waited out and retried.
 */
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

export interface NativeBlockMove {
  id: string;
  block: number;
  time: string;
  tx: string;
  amount: number;
  from: string;
  to: string;
}

interface BlockTx {
  hash: string;
  from: string;
  to: string | null;
  value: string;
  transactionIndex: string;
}

export interface BlockScanResult {
  moves: NativeBlockMove[];
  /** Last block read with every block before it (from `from` on); `from - 1` if none. */
  lastBlock: number;
  blocksRead: number;
  txsRead: number;
  requests: number;
  throttled: number;
}

export async function scanNativeBlocks(opts: {
  url: string;
  from: number;
  to: number;
  minAmount: number;
  timeLimitMs: number;
  batch?: number;
  parallel?: number;
  /** Pause between windows, for nodes with a per-minute limit. */
  pauseMs?: number;
  userAgent: string;
}): Promise<BlockScanResult> {
  const batch = opts.batch ?? 20;
  const parallel = opts.parallel ?? 2;
  const started = Date.now();
  const r: BlockScanResult = { moves: [], lastBlock: opts.from - 1, blocksRead: 0, txsRead: 0, requests: 0, throttled: 0 };

  async function getBatch(numbers: number[]): Promise<Map<number, { timestamp: string; transactions: BlockTx[] }>> {
    const got = new Map<number, { timestamp: string; transactions: BlockTx[] }>();
    let todo = numbers;
    for (let attempt = 1; todo.length; attempt++) {
      if (attempt > 8) throw new Error(`PublicNode blocks: gave up on ${todo.length} block(s) from ${todo[0]}`);
      r.requests++;
      let res: Response;
      try {
        res = await fetch(opts.url, {
          method: "POST",
          headers: { "content-type": "application/json", "user-agent": opts.userAgent },
          body: JSON.stringify(todo.map((n) => ({ jsonrpc: "2.0", id: n, method: "eth_getBlockByNumber", params: [`0x${n.toString(16)}`, true] }))),
          signal: AbortSignal.timeout(60_000),
        });
      } catch {
        await sleep(1500 * attempt);
        continue;
      }
      if (res.status === 429 || res.status >= 500) {
        if (res.status === 429) r.throttled++;
        await sleep(1500 * attempt);
        continue;
      }
      if (!res.ok) throw new Error(`PublicNode blocks: HTTP ${res.status}`);
      const body = (await res.json()) as { id: number; result?: { timestamp: string; transactions: BlockTx[] } | null }[] | { id: number };
      const list = Array.isArray(body) ? body : [];
      for (const x of list) if (x.result) got.set(x.id, x.result);
      todo = todo.filter((n) => !got.has(n));
      if (todo.length) await sleep(1000 * attempt);
    }
    return got;
  }

  // Windows of `batch * parallel` blocks, read together; the cursor moves only after a whole window.
  for (let a = opts.from; a <= opts.to; a += batch * parallel) {
    if (Date.now() - started > opts.timeLimitMs) break;
    const window: number[][] = [];
    for (let b = a; b <= Math.min(opts.to, a + batch * parallel - 1); b += batch) {
      window.push(Array.from({ length: Math.min(batch, opts.to - b + 1) }, (_, i) => b + i));
    }
    const parts = await Promise.all(window.map(getBatch));
    for (const part of parts) {
      for (const [n, block] of part) {
        r.blocksRead++;
        const time = new Date(parseInt(block.timestamp, 16) * 1000).toISOString();
        for (const tx of block.transactions) {
          r.txsRead++;
          if (!tx.to) continue;
          const amount = Number(BigInt(tx.value)) / 1e18;
          if (amount < opts.minAmount) continue;
          r.moves.push({ id: `${tx.hash}:native`, block: n, time, tx: tx.hash, amount, from: tx.from.toLowerCase(), to: tx.to.toLowerCase() });
        }
      }
    }
    r.lastBlock = window[window.length - 1][window[window.length - 1].length - 1];
    if (opts.pauseMs) await sleep(opts.pauseMs);
  }
  return r;
}
