/**
 * Solana JSON-RPC (https://solana.com/docs/rpc). Methods used: getSignaturesForAddress,
 * getTransaction (jsonParsed), getTokenSupply. Fields: docs/DATA_SOURCES.md.
 *
 * Endpoint: Alchemy's Solana RPC with ALCHEMY_API_KEY when Solana is enabled on that app (free
 * plan, fast). Otherwise the public endpoint api.mainnet-beta.solana.com, which is rate limited,
 * so requests go one at a time with a pause and back off on 429.
 */
import { optionalEnv } from "./env";

const PUBLIC_RPC = "https://api.mainnet-beta.solana.com";
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

export interface Rpc {
  label: string;
  /** Parallel getTransaction requests this endpoint accepts. */
  concurrency: number;
  call<T>(method: string, params: unknown[]): Promise<T>;
}

function makeRpc(url: string, label: string, concurrency: number, minIntervalMs: number): Rpc {
  let next = 0;
  return {
    label,
    concurrency,
    async call<T>(method: string, params: unknown[]): Promise<T> {
      let lastError: unknown;
      for (let attempt = 0; attempt < 8; attempt++) {
        // Space requests out on rate-limited endpoints.
        const wait = next - Date.now();
        next = Math.max(Date.now(), next) + minIntervalMs;
        if (wait > 0) await sleep(wait);
        if (attempt > 0) await sleep(Math.min(20_000, 800 * 2 ** attempt));
        try {
          const res = await fetch(url, {
            method: "POST",
            headers: { "content-type": "application/json" },
            body: JSON.stringify({ jsonrpc: "2.0", id: 1, method, params }),
            signal: AbortSignal.timeout(60_000),
          });
          if (res.status === 429 || res.status >= 500) {
            lastError = new Error(`${label} ${method}: HTTP ${res.status}`);
            continue;
          }
          // Never put the URL in errors: it can contain the API key.
          if (!res.ok) throw new Error(`${label} ${method}: HTTP ${res.status}`);
          const body = (await res.json()) as { result?: T; error?: { code: number; message: string } };
          if (body.error) {
            if (body.error.code === 429 || body.error.code === -32429) {
              lastError = new Error(`${label} ${method}: rate limited`);
              continue;
            }
            throw new Error(`${label} ${method}: ${body.error.message}`);
          }
          return body.result as T;
        } catch (e) {
          if (e instanceof Error && !/rate limited|HTTP 429|HTTP 5\d\d|fetch failed|timeout|aborted/i.test(e.message)) throw e;
          lastError = e;
        }
      }
      throw lastError instanceof Error ? lastError : new Error(`${label} ${method}: request failed`);
    },
  };
}

/** Alchemy when the key can use Solana, otherwise the public endpoint. */
export async function pickRpc(): Promise<Rpc> {
  const key = optionalEnv("ALCHEMY_API_KEY");
  if (key) {
    const alchemy = makeRpc(`https://solana-mainnet.g.alchemy.com/v2/${key}`, "Alchemy Solana", 6, 0);
    try {
      await alchemy.call("getSlot", []);
      return alchemy;
    } catch {
      // Solana not enabled on this Alchemy app (HTTP 401/403): fall back.
    }
  }
  return makeRpc(PUBLIC_RPC, "Solana public RPC", 1, 260);
}

export interface SignatureInfo {
  signature: string;
  blockTime: number | null;
  err: unknown;
}

/**
 * Signatures of an account newer than `until` (exclusive), or, without `until`, back to
 * `stopBeforeMs`. Returned oldest first.
 */
export async function signaturesSince(
  rpc: Rpc,
  account: string,
  until: string | null,
  stopBeforeMs: number | null,
): Promise<SignatureInfo[]> {
  const out: SignatureInfo[] = [];
  let before: string | undefined;
  for (;;) {
    const page = await rpc.call<SignatureInfo[]>("getSignaturesForAddress", [
      account,
      { limit: 1000, ...(before ? { before } : {}), ...(until ? { until } : {}), commitment: "finalized" },
    ]);
    let done = page.length < 1000;
    for (const s of page) {
      if (stopBeforeMs !== null && s.blockTime !== null && s.blockTime * 1000 < stopBeforeMs) {
        done = true;
        break;
      }
      out.push(s);
    }
    if (done || page.length === 0) break;
    before = page[page.length - 1].signature;
  }
  return out.reverse();
}

interface ParsedIx {
  program?: string;
  parsed?: { type?: string; info?: Record<string, unknown> };
}
interface ParsedTx {
  blockTime: number | null;
  meta: { err: unknown; innerInstructions?: { instructions: ParsedIx[] }[] | null } | null;
  transaction: { message: { instructions: ParsedIx[] } };
}

export interface BurnInstruction {
  index: number;
  rawAmount: bigint;
}

/**
 * SPL `burn` / `burnChecked` instructions of `mint` from `tokenAccount` in a transaction (top level
 * and inner). `null` when the node does not have the transaction yet.
 */
export async function burnsInTransaction(
  rpc: Rpc,
  signature: string,
  mint: string,
  tokenAccount: string,
): Promise<{ blockTime: number; failed: boolean; burns: BurnInstruction[] } | null> {
  const tx = await rpc.call<ParsedTx | null>("getTransaction", [
    signature,
    { encoding: "jsonParsed", maxSupportedTransactionVersion: 1, commitment: "finalized" },
  ]);
  if (!tx || tx.blockTime === null) return null;
  const ixs = [
    ...tx.transaction.message.instructions,
    ...(tx.meta?.innerInstructions ?? []).flatMap((x) => x.instructions),
  ];
  const burns: BurnInstruction[] = [];
  ixs.forEach((ix, index) => {
    const type = ix.parsed?.type;
    const info = ix.parsed?.info;
    if (!info || (type !== "burn" && type !== "burnChecked")) return;
    if (info.mint !== mint || info.account !== tokenAccount) return;
    const raw =
      type === "burnChecked"
        ? (info.tokenAmount as { amount?: string } | undefined)?.amount
        : (info.amount as string | undefined);
    if (raw) burns.push({ index, rawAmount: BigInt(raw) });
  });
  return { blockTime: tx.blockTime, failed: tx.meta?.err != null, burns };
}

export async function tokenSupply(rpc: Rpc, mint: string): Promise<{ raw: bigint; decimals: number }> {
  const r = await rpc.call<{ value: { amount: string; decimals: number } }>("getTokenSupply", [mint, { commitment: "finalized" }]);
  return { raw: BigInt(r.value.amount), decimals: r.value.decimals };
}
