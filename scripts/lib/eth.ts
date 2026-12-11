/**
 * Ethereum execution and consensus (Beacon) APIs through Alchemy (ALCHEMY_API_KEY).
 * Methods: eth_blockNumber, eth_getBlockByNumber, eth_feeHistory, eth_maxPriorityFeePerGas and the
 * Beacon rewards endpoints. Fields and costs: docs/DATA_SOURCES.md.
 *
 * Every burn here is exact: per block, base fee × gas used (EIP-1559) + blob base fee × blob gas
 * used (EIP-4844). `eth_feeHistory` returns 1,024 blocks per call (base fees exact, gas used as a
 * ratio of the gas limit); the gas limit and blob limit are read from real blocks, and any chunk
 * that does not check out exactly is read block by block instead.
 */
import { optionalEnv } from "./env";

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const GAS_PER_BLOB = 131_072;

function key(): string {
  const k = optionalEnv("ALCHEMY_API_KEY");
  if (!k) throw new Error("ALCHEMY_API_KEY is not set");
  return k;
}

async function withRetry<T>(label: string, fn: () => Promise<Response>, parse: (r: Response) => Promise<T>): Promise<T> {
  let last: unknown;
  for (let attempt = 0; attempt < 8; attempt++) {
    if (attempt > 0) await sleep(Math.min(20_000, 700 * 2 ** attempt));
    try {
      const res = await fn();
      if (res.status === 429 || res.status >= 500) {
        last = new Error(`${label}: HTTP ${res.status}`);
        continue;
      }
      // Never include the URL: it contains the API key.
      if (!res.ok) throw new Error(`${label}: HTTP ${res.status}`);
      return await parse(res);
    } catch (e) {
      if (e instanceof Error && !/HTTP 429|HTTP 5\d\d|fetch failed|timeout|aborted|rate/i.test(e.message)) throw e;
      last = e;
    }
  }
  throw last instanceof Error ? last : new Error(`${label}: failed`);
}

export async function rpc<T>(method: string, params: unknown[]): Promise<T> {
  return withRetry(
    `Alchemy ${method}`,
    () =>
      fetch(`https://eth-mainnet.g.alchemy.com/v2/${key()}`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ jsonrpc: "2.0", id: 1, method, params }),
        signal: AbortSignal.timeout(60_000),
      }),
    async (res) => {
      const body = (await res.json()) as { result?: T; error?: { code: number; message: string } };
      if (body.error) {
        if (body.error.code === 429) throw new Error(`Alchemy ${method}: rate limited`);
        throw new Error(`Alchemy ${method}: ${body.error.message}`);
      }
      return body.result as T;
    },
  );
}

export async function beacon<T>(path: string, body?: unknown): Promise<{ status: number; data: T | null }> {
  return withRetry(
    `Alchemy Beacon ${path.replace(/\d+/g, "#")}`,
    () =>
      fetch(`https://eth-mainnetbeacon.g.alchemy.com/v2/${key()}${path}`, {
        method: body === undefined ? "GET" : "POST",
        headers: { "content-type": "application/json" },
        ...(body === undefined ? {} : { body: JSON.stringify(body) }),
        signal: AbortSignal.timeout(90_000),
      }),
    async (res) => ({ status: res.status, data: ((await res.json()) as { data: T }).data }),
  ).catch((e: unknown) => {
    // 404 = no block at that slot (missed): the caller tries the next one.
    if (e instanceof Error && /HTTP 404/.test(e.message)) return { status: 404, data: null };
    throw e;
  });
}

const hex = (n: number) => `0x${n.toString(16)}`;

export interface Block {
  number: number;
  timestamp: number;
  gasLimit: number;
  gasUsed: number;
  baseFeePerGas: bigint;
  blobGasUsed: number;
}

export async function getBlock(n: number | "finalized" | "latest"): Promise<Block> {
  const b = await rpc<Record<string, string> | null>("eth_getBlockByNumber", [typeof n === "number" ? hex(n) : n, false]);
  if (!b) throw new Error(`Block ${n} not found`);
  return {
    number: parseInt(b.number, 16),
    timestamp: parseInt(b.timestamp, 16),
    gasLimit: parseInt(b.gasLimit, 16),
    gasUsed: parseInt(b.gasUsed, 16),
    baseFeePerGas: BigInt(b.baseFeePerGas ?? "0x0"),
    blobGasUsed: b.blobGasUsed ? parseInt(b.blobGasUsed, 16) : 0,
  };
}

/** First block with timestamp ≥ `ts` (seconds), searched between `lo` and `hi` (block numbers). */
export async function firstBlockAtOrAfter(ts: number, lo: number, hi: number, cache = new Map<number, number>()): Promise<number> {
  const time = async (n: number) => {
    if (!cache.has(n)) cache.set(n, (await getBlock(n)).timestamp);
    return cache.get(n)!;
  };
  let a = lo;
  let b = hi;
  // Interpolation first (blocks are ~12 s apart), then bisection.
  while (b - a > 1) {
    const ta = await time(a);
    const tb = await time(b);
    if (ts <= ta) return a;
    if (ts > tb) return b + 1;
    let mid = a + Math.round(((ts - ta) / Math.max(1, tb - ta)) * (b - a));
    mid = Math.min(b - 1, Math.max(a + 1, mid));
    if ((await time(mid)) >= ts) b = mid;
    else a = mid;
    // Fall back to halving if interpolation stalls.
    if (b - a > 64) {
      const half = Math.floor((a + b) / 2);
      if ((await time(half)) >= ts) b = half;
      else a = half;
    }
  }
  return (await time(a)) >= ts ? a : b;
}

interface FeeHistory {
  oldestBlock: string;
  baseFeePerGas: string[];
  gasUsedRatio: number[];
  baseFeePerBlobGas?: string[];
  blobGasUsedRatio?: number[];
}

const nearInt = (x: number) => Math.abs(x - Math.round(x)) < 1e-6;

export interface RangeStats {
  /** Wei burned in [from, to]: base fees + blob fees. */
  burnedWei: bigint;
  blobBurnedWei: bigint;
  /** Base fee of every block, in gwei. */
  baseFeesGwei: number[];
  blocks: number;
  /** Blocks that had to be read one by one. */
  slowBlocks: number;
}

/** Exact burn of blocks [from, to] (inclusive, ≤ 1024 blocks). */
async function burnChunk(from: number, to: number, concurrency: number): Promise<RangeStats> {
  const count = to - from + 1;
  const [fh, first, last] = await Promise.all([
    rpc<FeeHistory>("eth_feeHistory", [hex(count), hex(to), []]),
    getBlock(from),
    getBlock(to),
  ]);
  if (parseInt(fh.oldestBlock, 16) !== from || fh.gasUsedRatio.length !== count) throw new Error(`feeHistory ${from}-${to}: unexpected range`);
  const baseFees = fh.baseFeePerGas.slice(0, count).map((x) => BigInt(x));
  const blobFees = (fh.baseFeePerBlobGas ?? []).slice(0, count).map((x) => BigInt(x));
  const blobRatios = fh.blobGasUsedRatio ?? [];

  // Gas used = ratio × gas limit. Most blocks share the limit of the chunk's end blocks; for those
  // the product is an exact integer. Blocks where it is not (another limit) are read one by one.
  const gasUsed: (number | null)[] = fh.gasUsedRatio.map((r) => {
    for (const limit of new Set([first.gasLimit, last.gasLimit])) {
      const g = r * limit;
      if (nearInt(g)) return Math.round(g);
    }
    return null;
  });
  // Blob gas used = ratio × max blob gas per block; the max comes from real blocks with blobs.
  let blobUsed: (number | null)[] = blobRatios.length ? blobRatios.map((r) => (r ? null : 0)) : new Array(count).fill(0);
  if (blobRatios.some((r) => r > 0)) {
    const iFirst = blobRatios.findIndex((r) => r > 0);
    const iLast = blobRatios.length - 1 - [...blobRatios].reverse().findIndex((r) => r > 0);
    const [bf, bl] = await Promise.all([
      iFirst === 0 ? first : getBlock(from + iFirst),
      iLast === count - 1 ? last : iLast === iFirst ? null : getBlock(from + iLast),
    ]);
    const maxes = [bf.blobGasUsed / blobRatios[iFirst], ...(bl ? [bl.blobGasUsed / blobRatios[iLast]] : [])];
    const max = Math.round(maxes[0]);
    if (maxes.every((m) => Math.abs(m - max) < 1e-3)) {
      blobUsed = blobRatios.map((r) => {
        if (!r) return 0;
        const blobs = (r * max) / GAS_PER_BLOB;
        return nearInt(blobs) ? Math.round(blobs) * GAS_PER_BLOB : null;
      });
    }
  }
  // The end blocks are known exactly; use them (and check the fast path against them).
  for (const [i, b] of [[0, first], [count - 1, last]] as const) {
    if (gasUsed[i] !== null && gasUsed[i] !== b.gasUsed) throw new Error(`Gas check failed at block ${b.number}`);
    gasUsed[i] = b.gasUsed;
    blobUsed[i] = b.blobGasUsed;
  }

  // Read the remaining unknown blocks one by one.
  const unknown = gasUsed.map((g, i) => (g === null || blobUsed[i] === null ? i : -1)).filter((i) => i >= 0);
  for (let k = 0; k < unknown.length; k += concurrency) {
    const idx = unknown.slice(k, k + concurrency);
    const part = await Promise.all(idx.map((i) => getBlock(from + i)));
    part.forEach((b, j) => {
      const i = idx[j];
      if (b.baseFeePerGas !== baseFees[i]) throw new Error(`Base fee mismatch at block ${b.number}`);
      gasUsed[i] = b.gasUsed;
      blobUsed[i] = b.blobGasUsed;
    });
  }
  const slow = unknown.length;
  let burned = 0n;
  let blobBurned = 0n;
  for (let i = 0; i < count; i++) {
    burned += baseFees[i] * BigInt(gasUsed[i]!);
    if (blobUsed[i]) blobBurned += (blobFees[i] ?? 0n) * BigInt(blobUsed[i]!);
  }
  return {
    burnedWei: burned + blobBurned,
    blobBurnedWei: blobBurned,
    baseFeesGwei: baseFees.map((w) => Number(w) / 1e9),
    blocks: count,
    slowBlocks: slow,
  };
}

/** Exact burn of blocks [from, to] (inclusive), any length. */
export async function burnRange(from: number, to: number, concurrency = 6): Promise<RangeStats> {
  const chunks: [number, number][] = [];
  for (let a = from; a <= to; a += 1024) chunks.push([a, Math.min(to, a + 1023)]);
  const out: RangeStats = { burnedWei: 0n, blobBurnedWei: 0n, baseFeesGwei: [], blocks: 0, slowBlocks: 0 };
  const parallel = Math.max(1, Math.floor(concurrency / 2));
  for (let i = 0; i < chunks.length; i += parallel) {
    const res = await Promise.all(chunks.slice(i, i + parallel).map(([a, b]) => burnChunk(a, b, concurrency)));
    for (const r of res) {
      out.burnedWei += r.burnedWei;
      out.blobBurnedWei += r.blobBurnedWei;
      out.baseFeesGwei.push(...r.baseFeesGwei);
      out.blocks += r.blocks;
      out.slowBlocks += r.slowBlocks;
    }
  }
  return out;
}

// ---------- issuance (consensus layer) ----------
export const BEACON_GENESIS = 1_606_824_023;
const SLOTS_PER_EPOCH = 32;
const SECONDS_PER_SLOT = 12;
const SYNC_COMMITTEE_SIZE = 512;

/**
 * Estimated ETH issued per day from one sample epoch, with the protocol's reward formula:
 * - the sync-committee reward of a participant equals total base rewards × 2/64 / 32 / 512, so it
 *   gives the full-participation issuance per epoch (B = reward × 524,288);
 * - the epoch's ideal attestation rewards give the participation of each duty (source, target,
 *   head; weights 14, 26, 14 of 64), and the sync participation comes from the committee rewards.
 * Issuance/epoch ≈ B × (14·ps + 26·pt + 14·ph + 2·psync) / 56 (the proposer's 8/64 scales with
 * what it includes). Penalties and missed proposals are not subtracted, so it is an upper bound
 * within ~1%.
 */
export async function issuancePerDay(epoch: number): Promise<{ eth: number; participation: number } | null> {
  const firstSlot = epoch * SLOTS_PER_EPOCH;
  let sync: { validator_index: string; reward: string }[] | null = null;
  for (let s = firstSlot; s < firstSlot + SLOTS_PER_EPOCH && !sync; s++) {
    const r = await beacon<{ validator_index: string; reward: string }[]>(`/eth/v1/beacon/rewards/sync_committee/${s}`, []);
    if (r.status === 200 && r.data?.length) sync = r.data;
  }
  const att = await beacon<{ ideal_rewards: { effective_balance: string; head: string; target: string; source: string }[] }>(
    `/eth/v1/beacon/rewards/attestations/${epoch}`,
    ["0"],
  );
  if (!sync || !att.data) return null;
  const rewards = sync.map((x) => Number(x.reward));
  const participant = Math.max(...rewards);
  if (participant <= 0) return null;
  const pSync = rewards.filter((x) => x > 0).length / SYNC_COMMITTEE_SIZE;
  const B = participant * SYNC_COMMITTEE_SIZE * SLOTS_PER_EPOCH * 32; // gwei per epoch, full participation
  // Base reward per increment: B = brpi × increments and brpi = 64e9 / √(balance) ⇒ brpi = 4.096e12 / B.
  const brpi = 4.096e12 / B;
  const top = att.data.ideal_rewards.reduce((a, b) => (Number(b.effective_balance) > Number(a.effective_balance) ? b : a));
  const inc = Number(top.effective_balance) / 1e9;
  const p = (v: string, w: number) => Math.min(1, Number(v) / ((inc * brpi * w) / 64));
  const ps = p(top.source, 14);
  const pt = p(top.target, 26);
  const ph = p(top.head, 14);
  const perEpoch = (B * (14 * ps + 26 * pt + 14 * ph + 2 * pSync)) / 56;
  const epochsPerDay = 86_400 / (SECONDS_PER_SLOT * SLOTS_PER_EPOCH);
  return { eth: (perEpoch * epochsPerDay) / 1e9, participation: (14 * ps + 26 * pt + 14 * ph + 2 * pSync) / 56 };
}

export function epochAt(ts: number): number {
  return Math.floor((ts - BEACON_GENESIS) / (SECONDS_PER_SLOT * SLOTS_PER_EPOCH));
}
