/**
 * Crypto opportunities indicator: builds data/opportunities/crypto.json, its daily history and
 * circulating supply snapshots. Sources (docs/DATA_SOURCES.md, "Indicador de oportunidades"):
 *  - DefiLlama overview/fees (dataType dailyRevenue, dailyHoldersRevenue): revenue per protocol,
 *    summed into its parent protocol, which carries the token (lite/protocols2 → parentProtocols).
 *  - DefiLlama protocols (gecko_id, cmcId, listedAt) and hacks.
 *  - CoinMarketCap quotes/latest (Basic plan, CMC_API_KEY): price, market cap, FDV, supplies, volume.
 *  - DefiLlama coins chart: hourly prices of the last 24 h.
 * Runs with every data update; the history keeps one row per UTC day (the last run of the day wins).
 */
import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import path from "node:path";
import { z } from "zod";
import { addDays, toDay } from "../src/lib/dates";
import {
  CryptoOpportunitiesSchema,
  OpportunityHistorySchema,
  RULES,
  CryptoSeenSchema,
  VESTING_DONE,
  SupplySnapshotsSchema,
  percentileRank,
  statusFor,
  valuationFor,
  type CryptoItem,
} from "../src/lib/opportunities";
import { TOKENS } from "../src/tokens";
import { loadEnv } from "./lib/env";
import { fetchJson } from "./lib/http";

const DIR = path.join(process.cwd(), "data", "opportunities");
const HISTORY_DAYS = 400;

const OverviewSchema = z.object({
  protocols: z.array(
    z.object({
      defillamaId: z.string(),
      name: z.string(),
      category: z.string().nullable().optional(),
      parentProtocol: z.string().nullable().optional(),
      total30d: z.number().nullable().optional(),
      total60dto30d: z.number().nullable().optional(),
    }),
  ),
});

const ProtocolsSchema = z.array(
  z.object({
    id: z.string(),
    name: z.string(),
    symbol: z.string().nullable().optional(),
    gecko_id: z.string().nullable().optional(),
    cmcId: z.union([z.string(), z.number()]).nullable().optional(),
    mcap: z.number().nullable().optional(),
    logo: z.string().nullable().optional(),
    listedAt: z.number().nullable().optional(),
    parentProtocol: z.string().nullable().optional(),
  }),
);

const LiteSchema = z.object({
  parentProtocols: z.array(
    z.object({
      id: z.string(),
      name: z.string(),
      symbol: z.string().nullable().optional(),
      gecko_id: z.string().nullable().optional(),
      cmcId: z.union([z.string(), z.number()]).nullable().optional(),
      mcap: z.number().nullable().optional(),
      logo: z.string().nullable().optional(),
    }),
  ),
});

const HacksSchema = z.array(
  z.object({
    date: z.number(),
    amount: z.number().nullable().optional(),
    returnedFunds: z.number().nullable().optional(),
    defillamaId: z.union([z.string(), z.number()]).nullable().optional(),
  }),
);

const CmcMapSchema = z.object({ data: z.array(z.object({ id: z.number(), symbol: z.string(), slug: z.string() })) });

const CmcSchema = z.object({
  data: z.array(
    z.object({
      id: z.number(),
      symbol: z.string(),
      name: z.string(),
      circulating_supply: z.number().nullable(),
      total_supply: z.number().nullable().optional(),
      max_supply: z.number().nullable().optional(),
      quote: z.array(
        z.object({
          symbol: z.string(),
          price: z.number().nullable(),
          market_cap: z.number().nullable(),
          fully_diluted_market_cap: z.number().nullable().optional(),
          volume_24h: z.number().nullable().optional(),
          percent_change_24h: z.number().nullable().optional(),
        }),
      ),
    }),
  ),
});

const ChartSchema = z.object({
  coins: z.record(z.string(), z.object({ prices: z.array(z.object({ timestamp: z.number(), price: z.number() })) })),
});

interface Candidate {
  key: string;
  id: string;
  cmcId: number | null;
  symbol: string | null;
  llamaMcap: number | null;
  logoUrl: string | null;
  /** True when some member protocol has no listing date (listed before DefiLlama recorded it: old). */
  listedUnknown: boolean;
  name: string;
  sector: string;
  memberIds: Set<string>;
  listedAt: number | null;
  rev30: number;
  revPrev30: number;
  holders30: number;
  sectorRevenue: Map<string, number>;
}

const MeasuredSupplySchema = z.object({
  coveredThrough: z.string().nullable(),
  days: z.record(z.string(), z.object({ totalSupply: z.string(), burned: z.string() })),
});

/**
 * Circulating supply (total − burned) now vs 52 weeks earlier, from a site token's on-chain day
 * snapshots (data/<id>/cake_state.json; only CAKE has them). Weekly burn cycles make single days
 * swing by ~±30M, so each side takes the lowest value of a 14-day window (right after a burn).
 */
function netSupplyYearOf(siteId: string): number | null {
  const file = path.join(process.cwd(), "data", siteId, "cake_state.json");
  if (!existsSync(file)) return null;
  const parsed = MeasuredSupplySchema.safeParse(JSON.parse(readFileSync(file, "utf8")));
  if (!parsed.success || !parsed.data.coveredThrough) return null;
  const { days, coveredThrough } = parsed.data;
  const low = (end: string): number | null => {
    const values = Array.from({ length: 14 }, (_, i) => days[addDays(end, -i)])
      .filter((d): d is NonNullable<typeof d> => d !== undefined)
      .map((d) => Number(d.totalSupply) - Number(d.burned));
    return values.length >= 7 ? Math.min(...values) : null;
  };
  const now = low(coveredThrough);
  const before = low(addDays(coveredThrough, -364));
  return now !== null && before !== null && before > 0 ? now / before - 1 : null;
}

function readJsonFile<T extends z.ZodType>(file: string, schema: T, fallback: z.infer<T>): z.infer<T> {
  const full = path.join(DIR, file);
  if (!existsSync(full)) return fallback;
  return schema.parse(JSON.parse(readFileSync(full, "utf8")));
}

function writeJsonFile<T extends z.ZodType>(file: string, schema: T, value: z.infer<T>): void {
  const data = schema.parse(value);
  mkdirSync(DIR, { recursive: true });
  const body = Array.isArray(data) ? `[\n${data.map((r) => JSON.stringify(r)).join(",\n")}\n]\n` : `${JSON.stringify(data, null, 1)}\n`;
  const full = path.join(DIR, file);
  writeFileSync(`${full}.tmp`, body);
  renameSync(`${full}.tmp`, full);
}

const llama = <T extends z.ZodType>(url: string, schema: T, label: string) => fetchJson(url, schema, { label, retries: 3, timeoutMs: 120_000 });

async function main() {
  loadEnv();
  const key = process.env.CMC_API_KEY;
  if (!key) throw new Error("CMC_API_KEY is not set");
  const now = new Date();
  const today = toDay(now);

  const overview = (dataType: string) =>
    llama(
      `https://api.llama.fi/overview/fees?excludeTotalDataChart=true&excludeTotalDataChartBreakdown=true&dataType=${dataType}`,
      OverviewSchema,
      `DefiLlama overview ${dataType}`,
    );
  const [revenue, holders, protocols, lite, hacks] = await Promise.all([
    overview("dailyRevenue"),
    overview("dailyHoldersRevenue"),
    llama("https://api.llama.fi/protocols", ProtocolsSchema, "DefiLlama protocols"),
    llama("https://api.llama.fi/lite/protocols2?b=2", LiteSchema, "DefiLlama parent protocols"),
    llama("https://api.llama.fi/hacks", HacksSchema, "DefiLlama hacks"),
  ]);

  const parents = new Map(lite.parentProtocols.map((p) => [p.id, p]));
  const children = new Map(protocols.map((p) => [p.id, p]));
  const cmcNum = (v: string | number | null | undefined) => (v == null || v === "" ? null : Number(v));

  // Revenue entries → token (parent protocol when there is one, else the protocol itself).
  const candidates = new Map<string, Candidate>();
  for (const r of revenue.protocols) {
    const key = r.parentProtocol ?? r.defillamaId;
    const owner = parents.get(key) ?? children.get(r.defillamaId);
    const cmcId = cmcNum(owner?.cmcId);
    if (!owner?.gecko_id) continue;
    let c = candidates.get(key);
    if (!c) {
      c = {
        key,
        id: owner.gecko_id,
        cmcId: cmcId !== null && Number.isFinite(cmcId) ? cmcId : null,
        symbol: owner.symbol && owner.symbol !== "-" ? owner.symbol : null,
        llamaMcap: owner.mcap ?? null,
        logoUrl: owner.logo ?? null,
        listedUnknown: false,
        name: owner.name,
        sector: "",
        memberIds: new Set(),
        listedAt: null,
        rev30: 0,
        revPrev30: 0,
        holders30: 0,
        sectorRevenue: new Map(),
      };
      candidates.set(key, c);
    }
    c.memberIds.add(r.defillamaId);
    c.rev30 += r.total30d ?? 0;
    c.revPrev30 += r.total60dto30d ?? 0;
    if (r.category) c.sectorRevenue.set(r.category, (c.sectorRevenue.get(r.category) ?? 0) + (r.total30d ?? 0));
  }
  for (const h of holders.protocols) {
    const c = candidates.get(h.parentProtocol ?? h.defillamaId);
    if (c) c.holders30 += h.total30d ?? 0;
  }
  for (const p of protocols) {
    const c = candidates.get(p.parentProtocol ?? p.id);
    if (!c) continue;
    if (p.listedAt) c.listedAt = c.listedAt === null ? p.listedAt : Math.min(c.listedAt, p.listedAt);
    else c.listedUnknown = true;
  }
  // Two DefiLlama entries can point at the same token: keep the one with more revenue.
  const byToken = new Map<string, Candidate>();
  for (const c of candidates.values()) {
    c.sector = [...c.sectorRevenue].sort((a, b) => b[1] - a[1])[0]?.[0] ?? "Other";
    const prev = byToken.get(c.id);
    if (!prev || c.rev30 > prev.rev30) byToken.set(c.id, c);
  }
  const pool = [...byToken.values()].filter((c) => (c.rev30 * 365) / 30 >= 1_000_000);

  // Tokens without a CMC id in DefiLlama: our own token config first, then CMC's id map (0 credits)
  // by slug = CoinGecko id, or by a unique symbol whose market cap agrees with DefiLlama's (±50%).
  const known = new Map(TOKENS.map((t) => [t.sources.priceId.replace("coingecko:", ""), t.sources.cmcId]));
  const map = await fetchJson("https://pro-api.coinmarketcap.com/v1/cryptocurrency/map?listing_status=active&limit=5000&sort=cmc_rank", CmcMapSchema, {
    label: "CoinMarketCap map",
    headers: { "X-CMC_PRO_API_KEY": key, Accept: "application/json" },
    retries: 2,
  });
  const bySlug = new Map(map.data.map((m) => [m.slug, m.id]));
  const bySymbol = new Map<string, number[]>();
  for (const m of map.data) bySymbol.set(m.symbol.toUpperCase(), [...(bySymbol.get(m.symbol.toUpperCase()) ?? []), m.id]);
  const symbolGuesses = new Map<Candidate, number>();
  for (const c of pool) {
    if (c.cmcId !== null) continue;
    const ownId = known.get(c.id);
    const slugId = bySlug.get(c.id) ?? bySlug.get(c.id.replace(/-(governance-)?token$|-\d+$/, ""));
    if (ownId) c.cmcId = ownId;
    else if (slugId) c.cmcId = slugId;
    else if (c.symbol && c.llamaMcap && bySymbol.get(c.symbol.toUpperCase())?.length === 1) symbolGuesses.set(c, bySymbol.get(c.symbol.toUpperCase())![0]);
  }
  for (const [c, id] of symbolGuesses) c.cmcId = id;
  console.log(`candidates with ≥ $1M/yr revenue: ${pool.length} (${pool.filter((c) => c.cmcId === null).length} without a CMC id)`);

  // Market data from CoinMarketCap, 100 ids per call.
  const quotes = new Map<number, z.infer<typeof CmcSchema>["data"][number]>();
  const ids = [...new Set(pool.map((c) => c.cmcId).filter((id): id is number => id !== null))];
  for (let i = 0; i < ids.length; i += 100) {
    const res = await fetchJson(`https://pro-api.coinmarketcap.com/v3/cryptocurrency/quotes/latest?id=${ids.slice(i, i + 100).join(",")}`, CmcSchema, {
      label: "CoinMarketCap quotes/latest (batch)",
      headers: { "X-CMC_PRO_API_KEY": key, Accept: "application/json" },
      retries: 2,
    });
    for (const q of res.data) quotes.set(q.id, q);
  }

  const hackCutoff = now.getTime() / 1000 - RULES.hackLookbackDays * 86_400;
  // A hack counts when it lost at least $1M that was not returned.
  const hacked = new Set(
    hacks
      .filter((h) => h.date >= hackCutoff && h.defillamaId != null && (h.amount ?? 0) - (h.returnedFunds ?? 0) >= 1_000_000)
      .map((h) => String(h.defillamaId)),
  );

  type Row = Omit<CryptoItem, "valuationScore" | "valuation" | "sectorPeers" | "bases" | "status" | "unlock30d" | "spark" | "logo"> & {
    circulating: number | null;
    logoUrl: string | null;
  };
  const passed: Row[] = [];
  const excluded: z.infer<typeof CryptoOpportunitiesSchema>["excluded"] = [];
  const siteIds = new Map(TOKENS.filter((t) => t.enabled).map((t) => [t.sources.priceId.replace("coingecko:", ""), t.id]));

  for (const c of pool) {
    const q = c.cmcId !== null ? quotes.get(c.cmcId) : undefined;
    const usd = q?.quote.find((x) => x.symbol === "USD");
    if (!q || !usd?.price || !usd.market_cap || c.cmcId === null) continue;
    // A symbol match is kept only if both sources roughly agree on the market cap.
    if (symbolGuesses.has(c) && c.llamaMcap && Math.abs(usd.market_cap / c.llamaMcap - 1) > 0.5) continue;
    const marketCap = usd.market_cap;
    const volume = usd.volume_24h ?? 0;
    const ageDays = c.listedUnknown ? Infinity : c.listedAt ? (now.getTime() / 1000 - c.listedAt) / 86_400 : 0;
    const reasons: ("marketCap" | "volume" | "age" | "hack")[] = [];
    if (marketCap < RULES.minMarketCap) reasons.push("marketCap");
    if (volume < RULES.minVolume24h) reasons.push("volume");
    if (ageDays < RULES.minAgeDays) reasons.push("age");
    if ([...c.memberIds, c.key].some((m) => hacked.has(m))) reasons.push("hack");
    if (reasons.length) {
      // Tiny tokens are just left out; larger ones are listed so the exclusion is visible.
      if (marketCap >= RULES.minMarketCap) excluded.push({ id: c.id, symbol: q.symbol, name: c.name, reasons });
      continue;
    }
    const revenueAnnual = (c.rev30 * 365) / 30;
    const holdersAnnual = (c.holders30 * 365) / 30;
    const fdv = usd.fully_diluted_market_cap ?? null;
    const cap = q.max_supply ?? q.total_supply ?? null;
    passed.push({
      id: c.id,
      cmcId: c.cmcId,
      symbol: q.symbol,
      name: c.name,
      sector: c.sector,
      siteId: siteIds.get(c.id) ?? null,
      logoUrl: c.logoUrl,
      price: usd.price,
      change24hPct: usd.percent_change_24h ?? null,
      marketCap,
      fdv,
      volume24h: volume,
      circulating: q.circulating_supply,
      circulatingRatio: cap && q.circulating_supply ? Math.min(1, q.circulating_supply / cap) : null,
      revenue30d: c.rev30,
      revenuePrev30d: c.revPrev30,
      revenueAnnual,
      revenueTrend: c.revPrev30 > 0 ? c.rev30 / c.revPrev30 : null,
      holdersAnnual,
      holderYield: holdersAnnual / marketCap,
      mcRev: revenueAnnual > 0 ? marketCap / revenueAnnual : null,
      fdvRev: revenueAnnual > 0 && fdv ? fdv / revenueAnnual : null,
    });
  }
  passed.sort((a, b) => b.marketCap - a.marketCap);
  const universe = passed.slice(0, RULES.maxUniverse);

  // Supply snapshots: one per day, used to measure unlocks over 30 days.
  const snapshots = readJsonFile("crypto_supply.json", SupplySnapshotsSchema, []).filter((s) => s.date !== today);
  snapshots.push({ date: today, supply: Object.fromEntries(universe.filter((r) => r.circulating).map((r) => [r.id, r.circulating as number])) });
  const keptSnapshots = snapshots.filter((s) => s.date >= addDays(today, -HISTORY_DAYS));
  const base30 = keptSnapshots.find((s) => s.date === addDays(today, -30));

  // Hourly prices of the last 24 h, 25 coins per call.
  const spark = new Map<string, number[]>();
  const chart = async (coins: string[]) => {
    const res = await fetchJson(`https://coins.llama.fi/chart/${coins.join(",")}?span=24&period=1h`, ChartSchema, {
      label: "DefiLlama coins chart",
      retries: 1,
    });
    for (const [k, v] of Object.entries(res.coins)) spark.set(k.replace("coingecko:", ""), v.prices.map((p) => p.price));
  };
  for (let i = 0; i < universe.length; i += 20) {
    const batch = universe.slice(i, i + 20).map((r) => `coingecko:${encodeURIComponent(r.id)}`);
    try {
      await chart(batch);
    } catch {
      // One unknown coin fails the whole batch: retry one by one and skip the failing ones.
      for (const coin of batch) await chart([coin]).catch(() => console.warn(`no 24 h prices for ${coin}`));
    }
  }

  // Logos: DefiLlama's icon CDN at 64 px, saved once under data/opportunities/logos so visitors'
  // browsers never load third-party images (copied into the site by scripts/copy-opportunity-logos.mjs).
  const logoDir = path.join(DIR, "logos");
  mkdirSync(logoDir, { recursive: true });
  const logos = new Map<string, string>();
  const safeId = (id: string) => id.replace(/[^a-z0-9-]/gi, "_");
  await Promise.all(
    universe.map(async (r) => {
      const file = path.join(logoDir, `${safeId(r.id)}.webp`);
      if (!existsSync(file) && r.logoUrl?.startsWith("https://icons.llamao.fi/")) {
        try {
          const res = await fetch(`${r.logoUrl}?w=64&h=64`, { signal: AbortSignal.timeout(30_000) });
          const type = res.headers.get("content-type") ?? "";
          if (res.ok && type.startsWith("image/webp")) writeFileSync(file, Buffer.from(await res.arrayBuffer()));
        } catch (e) {
          console.warn(`logo ${r.id}: ${String(e)}`);
        }
      }
      if (existsSync(file)) logos.set(r.id, `/opp-logos/${safeId(r.id)}.webp`);
    }),
  );

  // Valuation: percentile of MC/Revenue and FDV/Revenue among sector peers (or the whole universe).
  const bySector = new Map<string, Row[]>();
  for (const r of universe) bySector.set(r.sector, [...(bySector.get(r.sector) ?? []), r]);
  const values = (rows: Row[], k: "mcRev" | "fdvRev") => rows.map((r) => r[k]).filter((v): v is number => v !== null);

  // Net supply change over 52 weeks for site tokens measured on-chain (issued − burned per day).
  const netYear = new Map<string, number>();
  for (const r of universe) {
    if (!r.siteId) continue;
    const v = netSupplyYearOf(r.siteId);
    if (v !== null) netYear.set(r.id, v);
  }

  const items: CryptoItem[] = universe.map((r) => {
    const sectorRows = bySector.get(r.sector) ?? [];
    const peers = sectorRows.length >= RULES.minSectorPeers ? sectorRows : universe;
    const scores = [
      r.mcRev !== null ? percentileRank(r.mcRev, values(peers, "mcRev")) : null,
      r.fdvRev !== null ? percentileRank(r.fdvRev, values(peers, "fdvRev")) : null,
    ].filter((s): s is number => s !== null);
    const valuationScore = scores.length ? scores.reduce((a, b) => a + b, 0) / scores.length : null;
    const past = base30?.supply[r.id];
    const unlock30d = past && r.circulating ? r.circulating / past - 1 : null;
    const bases = {
      revenue: r.revenueAnnual >= RULES.minRevenueAnnual,
      burn: r.holderYield >= RULES.minHolderYield,
      supply: (r.circulatingRatio ?? 0) >= RULES.minCirculatingRatio || r.id in VESTING_DONE || (netYear.get(r.id) ?? 0) < 0,
      cheap: valuationScore !== null && valuationScore <= RULES.maxCheapScore && r.mcRev !== null && r.mcRev <= RULES.maxCheapMcRev,
    };
    const { circulating: _c, logoUrl: _l, ...rest } = r;
    void _c;
    void _l;
    return {
      ...rest,
      logo: logos.get(r.id) ?? null,
      spark: spark.get(r.id) ?? [],
      unlock30d,
      valuationScore,
      valuation: valuationFor(valuationScore),
      sectorPeers: peers === universe ? 0 : peers.length,
      bases,
      ...(r.id in VESTING_DONE ? { vestingDone: true } : {}),
      ...(netYear.has(r.id) ? { netSupplyYear: netYear.get(r.id) } : {}),
      status: statusFor(bases),
    };
  });

  const history = readJsonFile("crypto_history.json", OpportunityHistorySchema, []).filter((h) => h.date !== today);
  history.push({ date: today, hot: items.filter((i) => i.status === "hot").map((i) => i.id), near: items.filter((i) => i.status === "near").map((i) => i.id) });

  writeJsonFile("crypto.json", CryptoOpportunitiesSchema, { updatedAt: now.toISOString(), date: today, candidates: pool.length, items, excluded });
  writeJsonFile("crypto_history.json", OpportunityHistorySchema, history.filter((h) => h.date >= addDays(today, -HISTORY_DAYS)));
  const seen = readJsonFile("crypto_seen.json", CryptoSeenSchema, {});
  for (const item of items) seen[item.id] = { lastSeen: today, item: { ...item, spark: [] } };
  writeJsonFile("crypto_seen.json", CryptoSeenSchema, seen);
  writeJsonFile("crypto_supply.json", SupplySnapshotsSchema, keptSnapshots);

  const count = (s: string) => items.filter((i) => i.status === s).length;
  console.log(`universe ${items.length} · hot ${count("hot")} · near ${count("near")} · watch ${count("watch")} · excluded ${excluded.length}`);
}

main().catch((e: unknown) => {
  console.error(String(e).replaceAll(process.env.CMC_API_KEY ?? "\u0000", "***"));
  process.exit(1);
});
