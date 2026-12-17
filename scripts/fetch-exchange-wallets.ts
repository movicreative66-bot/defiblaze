/**
 * Exchange wallets from the exchanges' own proof-of-reserves address lists (docs/DATA_SOURCES.md,
 * "Wallets de exchanges"). Writes data/whales/exchange_wallets.json and exchange_sources.json.
 *
 *  - Binance: the public page's API gives the snapshots (`auditProofSnapshotCondition`) and the archive URL
 *    (`por/getDownloadUrl?auditId=PR<ddMONyy>`). From the archive only `<id>_HotCold.csv` is used
 *    (coin,network,address,balance,Height,Third party custodian name). From `<id>_Deposit.csv` (customer deposit
 *    addresses, same columns, >12M rows) only BNB Chain is kept (≈260,000), in the robot's cache
 *    (.cache/whales/deposits_bsc.txt, not in the repository); Ethereum's 9M+ are too many to keep.
 *  - OKX: the downloads page lists `por_csv_<yyyymmddhh>_V<n>.zip`; each row is
 *    coin,Type,Network,Snapshot Height,address,amount,message.
 *
 * A source whose snapshot did not change is not downloaded again. If one exchange fails, the previous
 * rows of that exchange are kept. Usage: npm run fetch:exchange-wallets
 */
import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import path from "node:path";
import { createInterface } from "node:readline";
import { z } from "zod";
import { readData, writeData } from "./lib/io";
import { fetchJson } from "./lib/http";
import { okxCandidates } from "./lib/okx";
import { listZip, readZipEntry, streamZipEntry } from "./lib/zip";
import { DEPOSITS_CACHE_DIR } from "./lib/whales-evm";
import {
  ExchangeSourcesSchema,
  ExchangeWalletsSchema,
  type ExchangeWallet,
  type WhaleChain,
} from "../src/lib/whales";

const DIR = "whales";
const UA = { "User-Agent": "DefiBlaze (defiblaze.online)" };
const MONTHS = ["JAN", "FEB", "MAR", "APR", "MAY", "JUN", "JUL", "AUG", "SEP", "OCT", "NOV", "DEC"];

/** Network names used in the exchanges' files → our chain ids. */
const NETWORKS: Record<string, WhaleChain> = { ETH: "eth", BSC: "bsc", SOL: "sol", BTC: "btc", HYPE: "hype", XLM: "xlm" };

/** Solana and Bitcoin base58 addresses are case-sensitive; EVM and Bitcoin bech32 (bc1…) addresses are not. */
/**
 * A stored list made before a network was added (Bitcoin, then HyperEVM and Stellar in phase W7) is read again even if the snapshot
 * did not change. OKX lists no HYPE or XLM wallets, so its list only needs Bitcoin.
 */
const complete = (prev: Source | undefined) => "btc" in (prev?.counts ?? {}) && (prev?.exchange !== "Binance" || ("hype" in (prev?.counts ?? {}) && "xlm" in (prev?.counts ?? {})));

const norm = (chain: WhaleChain, a: string) => {
  const t = a.trim();
  // Solana base58 and Stellar StrKey (upper-case base32) addresses are kept as written.
  if (chain === "sol" || chain === "xlm") return t;
  if (chain === "btc") return /^bc1/i.test(t) ? t.toLowerCase() : t;
  return t.toLowerCase();
};

type Source = z.infer<typeof ExchangeSourcesSchema>["sources"][number];

/**
 * fetch with 3 tries (waits of 20 s and 60 s): the exchanges' pages and CDNs sometimes fail for a moment (403, 429, 5xx,
 * dropped connections; one run on 2026-12-16 failed this way and the next one worked).
 */
async function fetchRetry(url: string, init: RequestInit, label: string): Promise<Response> {
  let last: unknown;
  for (let attempt = 0; attempt < 3; attempt++) {
    if (attempt > 0) await new Promise((r) => setTimeout(r, attempt === 1 ? 20_000 : 60_000));
    try {
      const res = await fetch(url, init);
      if (res.ok) return res;
      last = new Error(`${label}: HTTP ${res.status}`);
      if (![403, 408, 429].includes(res.status) && res.status < 500) break;
    } catch (e) {
      last = e instanceof Error ? new Error(`${label}: ${e.message}`) : e;
    }
  }
  throw last instanceof Error ? last : new Error(`${label}: failed`);
}

async function download(url: string, label: string): Promise<Buffer> {
  const res = await fetchRetry(url, { headers: UA, signal: AbortSignal.timeout(15 * 60_000) }, label);
  return Buffer.from(await res.arrayBuffer());
}

function* csvLines(text: string): Generator<string[]> {
  let start = 0;
  for (;;) {
    const end = text.indexOf("\n", start);
    const line = (end < 0 ? text.slice(start) : text.slice(start, end)).replace(/\r$/, "");
    if (line) yield line.split(",");
    if (end < 0) return;
    start = end + 1;
  }
}

async function binance(prev: Source | undefined): Promise<{ source: Source; wallets: ExchangeWallet[] } | null> {
  const cond = await fetchJson(
    "https://www.binance.com/bapi/apex/v1/public/apex/market/query/auditProofSnapshotCondition",
    z.object({ data: z.array(z.string()).min(1) }),
    { label: "Binance PoR snapshots", headers: UA },
  );
  // "01/12/26 00:00:00 UTC | BTC Block Height 978255" → 2026-12-01, audit id PR01DEC26.
  const m = /^(\d{2})\/(\d{2})\/(\d{2}) /.exec(cond.data[0]);
  if (!m) throw new Error(`Binance PoR: unexpected snapshot label "${cond.data[0].slice(0, 40)}"`);
  const [, dd, mm, yy] = m;
  const auditId = `PR${dd}${MONTHS[Number(mm) - 1]}${yy}`;
  const depositsFile = path.join(DEPOSITS_CACHE_DIR, "deposits_bsc.txt");
  const depositsCurrent = existsSync(depositsFile) && readFileSync(depositsFile, "utf8").slice(0, 200).startsWith(`# Binance ${auditId}\n`);
  if (prev?.fileId === auditId && depositsCurrent && complete(prev)) return null;
  const link = await fetchJson(
    `https://www.binance.com/bapi/apex/v1/public/apex/market/por/getDownloadUrl?auditId=${auditId}`,
    z.object({ data: z.string().url() }),
    { label: "Binance PoR download URL", headers: UA },
  );
  const zip = await download(link.data, "Binance PoR archive");
  const entry = listZip(zip).find((e) => /_HotCold\.csv$/.test(e.name) && !e.name.startsWith("__MACOSX"));
  if (!entry) throw new Error("Binance PoR: HotCold.csv not in the archive");
  const wallets = new Map<string, ExchangeWallet>();
  const lines = csvLines(readZipEntry(zip, entry).toString("utf8"));
  const header = lines.next().value;
  if (!header || header[1] !== "network" || header[2] !== "address") throw new Error(`Binance PoR: unexpected header ${header?.join(",")}`);
  for (const r of lines) {
    const chain = NETWORKS[r[1]];
    if (!chain || !r[2]) continue;
    const address = norm(chain, r[2]);
    wallets.set(`${chain}:${address}`, { chain, address, exchange: "Binance", kind: "hotCold" });
  }
  // Customer deposit addresses on BNB Chain → the robot's cache.
  const dep = listZip(zip).find((e) => /_Deposit\.csv$/.test(e.name) && !e.name.startsWith("__MACOSX"));
  if (!dep) throw new Error("Binance PoR: Deposit.csv not in the archive");
  const bsc = new Set<string>();
  let first = true;
  for await (const line of createInterface({ input: streamZipEntry(zip, dep), crlfDelay: Infinity })) {
    if (first) {
      first = false;
      if (!line.startsWith("coin,network,address")) throw new Error(`Binance PoR: unexpected deposit header ${line.slice(0, 60)}`);
      continue;
    }
    const c1 = line.indexOf(",");
    const c2 = line.indexOf(",", c1 + 1);
    if (line.slice(c1 + 1, c2) !== "BSC") continue;
    const c3 = line.indexOf(",", c2 + 1);
    bsc.add(line.slice(c2 + 1, c3).trim().toLowerCase());
  }
  if (bsc.size < 1_000) throw new Error(`Binance PoR: only ${bsc.size} BNB Chain deposit addresses`);
  mkdirSync(DEPOSITS_CACHE_DIR, { recursive: true });
  writeFileSync(`${depositsFile}.tmp`, `# Binance ${auditId}\n${[...bsc].join("\n")}\n`);
  renameSync(`${depositsFile}.tmp`, depositsFile);
  console.log(`Binance: ${bsc.size} BNB Chain deposit addresses cached`);
  return { source: makeSource("Binance", `20${yy}-${mm}-${dd}`, auditId, link.data, wallets), wallets: [...wallets.values()] };
}

async function okx(prev: Source | undefined): Promise<{ source: Source; wallets: ExchangeWallet[] } | null> {
  const res = await fetchRetry("https://www.okx.com/proof-of-reserves/download", { headers: { ...UA, Accept: "text/html" }, signal: AbortSignal.timeout(60_000) }, "OKX PoR page");
  const listed = [...(await res.text()).matchAll(/static\.okx\.com\/cdn\/okx\/por\/chain\/(por_csv_\d{10}_V\d+)\.zip/g)].map((m) => m[1]);
  const keep = prev && complete(prev);
  // The page sometimes comes back without the table; with a usable list already saved, that is not an error.
  if (!listed.length) {
    if (keep) {
      console.warn("OKX PoR page: no address archive listed this time; keeping the saved list");
      return null;
    }
    throw new Error("OKX PoR page: no address archive found");
  }
  let zip: Buffer | null = null;
  let fileId = "";
  for (const id of okxCandidates(listed)) {
    if (keep && id <= prev.fileId) break;
    try {
      zip = await download(`https://static.okx.com/cdn/okx/por/chain/${id}.zip`, `OKX PoR archive ${id}`);
      fileId = id;
      break;
    } catch (e) {
      console.warn(e instanceof Error ? e.message : String(e));
    }
  }
  if (!zip) {
    if (keep) {
      console.warn(`OKX PoR: no newer archive could be downloaded; keeping ${prev.fileId}`);
      return null;
    }
    throw new Error("OKX PoR: no listed archive could be downloaded");
  }
  const last = /^por_csv_(\d{4})(\d{2})(\d{2})/.exec(fileId) as RegExpExecArray;
  const url = `https://static.okx.com/cdn/okx/por/chain/${fileId}.zip`;
  const entry = listZip(zip).find((e) => e.name.endsWith(".csv"));
  if (!entry) throw new Error("OKX PoR: no CSV in the archive");
  const wallets = new Map<string, ExchangeWallet>();
  // The file opens with a coin,amount summary; address rows have 7 columns.
  for (const r of csvLines(readZipEntry(zip, entry).toString("utf8"))) {
    if (r.length < 7 || r[1] === "Type") continue;
    const chain = NETWORKS[r[2]];
    if (!chain || !r[4]) continue;
    const address = norm(chain, r[4]);
    wallets.set(`${chain}:${address}`, { chain, address, exchange: "OKX", kind: "reserve" });
  }
  return { source: makeSource("OKX", `${last[1]}-${last[2]}-${last[3]}`, fileId, url, wallets), wallets: [...wallets.values()] };
}

function makeSource(exchange: string, snapshot: string, fileId: string, url: string, wallets: Map<string, ExchangeWallet>): Source {
  const counts: Record<string, number> = {};
  for (const w of wallets.values()) counts[w.chain] = (counts[w.chain] ?? 0) + 1;
  return { exchange, snapshot, fileId, url, fetchedAt: new Date().toISOString(), counts };
}

async function main() {
  const prevSources = readData(DIR, "exchange_sources.json", ExchangeSourcesSchema)?.sources ?? [];
  let wallets = readData(DIR, "exchange_wallets.json", ExchangeWalletsSchema) ?? [];
  const sources = [...prevSources];
  let failed = false;
  for (const [name, run] of [["Binance", binance], ["OKX", okx]] as const) {
    try {
      const prev = prevSources.find((s) => s.exchange === name);
      const got = await run(prev);
      if (!got) {
        console.log(`${name}: snapshot ${prev?.snapshot} unchanged`);
        continue;
      }
      wallets = [...wallets.filter((w) => w.exchange !== name), ...got.wallets];
      const i = sources.findIndex((s) => s.exchange === name);
      if (i >= 0) sources[i] = got.source;
      else sources.push(got.source);
      console.log(`${name}: snapshot ${got.source.snapshot}, ${JSON.stringify(got.source.counts)}`);
    } catch (e) {
      failed = true;
      console.error(`${name}: ${e instanceof Error ? e.message : String(e)}`);
    }
  }
  wallets.sort((a, b) => a.chain.localeCompare(b.chain) || a.exchange.localeCompare(b.exchange) || a.address.localeCompare(b.address));
  writeData(DIR, "exchange_wallets.json", ExchangeWalletsSchema, wallets);
  writeData(DIR, "exchange_sources.json", ExchangeSourcesSchema, { sources });
  if (failed) process.exitCode = 1;
}

main().catch((e) => {
  console.error(e instanceof Error ? e.message : String(e));
  process.exit(1);
});
