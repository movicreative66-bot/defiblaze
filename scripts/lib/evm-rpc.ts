/**
 * JSON-RPC client for EVM chains with retries, a request budget and a running cost count. Used by the whale
 * trackers with two endpoints per chain: Alchemy (ALCHEMY_API_KEY, metered in compute units) and PublicNode
 * (free, no key; production use allowed by its terms). Costs per method: docs/DATA_SOURCES.md.
 * Error messages never include the URL (Alchemy's contains the key).
 */
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** Alchemy compute units per method (https://www.alchemy.com/docs/reference/compute-unit-costs, 2026-12-15). */
export const ALCHEMY_CU: Record<string, number> = {
  alchemy_getAssetTransfers: 120,
  alchemy_getTokenBalances: 20,
  eth_getLogs: 60,
  eth_getBalance: 20,
  eth_getCode: 20,
  eth_call: 26,
  eth_blockNumber: 10,
  // Bitcoin JSON-RPC (bitcoin-mainnet): 10 CU each.
  getblock: 10,
  getblockhash: 10,
  getblockcount: 10,
  // Solana (solana-mainnet).
  getSignaturesForAddress: 40,
  getTransaction: 40,
  getMultipleAccounts: 20,
  getTokenLargestAccounts: 20,
  getTokenAccountsByOwner: 10,
  getBalance: 10,
};

export interface EvmRpc {
  readonly name: string;
  call<T>(method: string, params: unknown[]): Promise<T>;
  /** Requests made and Alchemy compute units spent so far. */
  readonly stats: { calls: number; cu: number };
}

export function evmRpc(name: string, url: string, opts: { metered?: boolean; timeoutMs?: number } = {}): EvmRpc {
  const stats = { calls: 0, cu: 0 };
  return {
    name,
    stats,
    async call<T>(method: string, params: unknown[]): Promise<T> {
      let last: unknown;
      for (let attempt = 0; attempt < 6; attempt++) {
        if (attempt > 0) await sleep(Math.min(20_000, 800 * 2 ** attempt));
        stats.calls++;
        if (opts.metered) stats.cu += ALCHEMY_CU[method] ?? 26;
        try {
          const res = await fetch(url, {
            method: "POST",
            headers: { "content-type": "application/json" },
            body: JSON.stringify({ jsonrpc: "2.0", id: 1, method, params }),
            signal: AbortSignal.timeout(opts.timeoutMs ?? 60_000),
          });
          // PublicNode sometimes answers 403 for a few minutes when it is busy (seen on BNB Chain on 2026-12-16): retried,
          // with longer waits. On Alchemy a 403 means the network is not enabled, so it is not retried.
          if (res.status === 429 || res.status >= 500 || (res.status === 403 && !opts.metered)) {
            last = new Error(`${name} ${method}: HTTP ${res.status}`);
            if (res.status === 403) await sleep(15_000 * (attempt + 1));
            continue;
          }
          if (!res.ok) throw new Error(`${name} ${method}: HTTP ${res.status}`);
          const body = (await res.json()) as { result?: T; error?: { code: number; message: string } };
          if (body.error) {
            if (body.error.code === 429 || /rate|limit exceeded|too many/i.test(body.error.message)) {
              last = new Error(`${name} ${method}: rate limited`);
              continue;
            }
            throw new Error(`${name} ${method}: ${body.error.message.slice(0, 200)}`);
          }
          return body.result as T;
        } catch (e) {
          if (e instanceof Error && (!/HTTP 429|HTTP 403|HTTP 5\d\d|fetch failed|timeout|aborted|rate limited/i.test(e.message) || (opts.metered && /HTTP 403/.test(e.message)))) throw e;
          last = e;
        }
      }
      throw last instanceof Error ? last : new Error(`${name} ${method}: failed`);
    },
  };
}

/** Runs `fn` over `items` with at most `n` in flight. */
export async function mapLimit<T, R>(items: T[], n: number, fn: (item: T) => Promise<R>): Promise<R[]> {
  const out: R[] = new Array(items.length);
  let next = 0;
  await Promise.all(
    Array.from({ length: Math.min(n, items.length) }, async () => {
      while (next < items.length) {
        const i = next++;
        out[i] = await fn(items[i]);
      }
    }),
  );
  return out;
}
