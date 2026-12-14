/**
 * Stock opportunities indicator: builds data/opportunities/stocks.json and its daily history.
 * Sources (docs/DATA_SOURCES.md, "Indicador de oportunidades: acciones"):
 *  - CoinMarketCap map + quotes/latest + info (Basic plan, CMC_API_KEY): tokenized stocks (Ondo, xStock,
 *    Robinhood, Coinbase, …), their price, 24 h change and logo. The token price stands in for the
 *    share price.
 *  - SEC EDGAR company_tickers, submissions (SIC code) and companyfacts (US GAAP figures): revenue,
 *    profit, cash flow, debt, dividends, buybacks and shares. Cached in stocks_sec.json and refreshed
 *    weekly, a few companies per run, to stay well inside the SEC's fair-access limits.
 *  - DefiLlama coins chart: hourly prices of the token over the last 24 h.
 */
import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import path from "node:path";
import { z } from "zod";
import { addDays, toDay } from "../src/lib/dates";
import {
  OpportunityHistorySchema,
  STOCK_RULES,
  StockOpportunitiesSchema,
  StockSeenSchema,
  percentileRank,
  sectorForSic,
  statusFor,
  valuationFor,
  type StockItem,
} from "../src/lib/opportunities";
import { loadEnv } from "./lib/env";
import { fetchJson } from "./lib/http";
import { extractFundamentals, secCompanyFacts, secSubmissions, secTickers, type Fundamentals } from "./lib/sec";

const DIR = path.join(process.cwd(), "data", "opportunities");
const HISTORY_DAYS = 400;
const SEC_REFRESH_DAYS = 7;
/** Companies whose SEC data is (re)loaded per run; the first local run sets STOCKS_SEC_MAX higher. */
const SEC_PER_RUN = Number(process.env.STOCKS_SEC_MAX ?? 40);
/** Tokens trading less than this per day are not used for the price (Ondo prices track the share even with little volume). */
const MIN_TOKEN_VOLUME = 0;
/** Token prices within this distance of the median count as agreeing (Ondo adds dividends to its price). */
const PRICE_TOLERANCE = 0.06;

const CmcMapSchema = z.object({
  data: z.array(
    z.object({
      id: z.number(),
      symbol: z.string(),
      name: z.string(),
      platform: z.object({ name: z.string(), token_address: z.string() }).nullable().optional(),
    }),
  ),
});

const CmcQuoteSchema = z.object({
  data: z.array(
    z.object({
      id: z.number(),
      symbol: z.string(),
      quote: z.array(
        z.object({
          symbol: z.string(),
          price: z.number().nullable(),
          volume_24h: z.number().nullable().optional(),
          percent_change_24h: z.number().nullable().optional(),
          last_updated: z.string().nullable().optional(),
        }),
      ),
    }),
  ),
});

const CmcInfoSchema = z.object({ data: z.record(z.string(), z.object({ id: z.number(), logo: z.string().nullable().optional() })) });

const ChartSchema = z.object({
  coins: z.record(z.string(), z.object({ prices: z.array(z.object({ timestamp: z.number(), price: z.number() })) })),
});

const FundamentalsSchema = z.object({
  periodEnd: z.string(),
  revenue: z.number(),
  revenuePrevYear: z.number().nullable(),
  netIncome: z.number(),
  operatingCashFlow: z.number(),
  capex: z.number(),
  operatingIncome: z.number().nullable(),
  depreciation: z.number().nullable(),
  interestExpense: z.number().nullable(),
  debt: z.number(),
  cash: z.number(),
  shares: z.number(),
  sharesYearAgo: z.number().nullable(),
  dividends: z.number(),
  buybacks: z.number(),
}) satisfies z.ZodType<Fundamentals>;

const SecCacheSchema = z.record(
  z.string(),
  z.object({ checkedAt: z.string(), sic: z.number().nullable(), fundamentals: FundamentalsSchema.nullable() }),
);
type SecCache = z.infer<typeof SecCacheSchema>;

/** CMC platform name → DefiLlama chain prefix (only chains DefiLlama prices). */
const LLAMA_CHAIN: Record<string, string> = {
  Solana: "solana",
  Ethereum: "ethereum",
  Base: "base",
  Arbitrum: "arbitrum",
  "BNB Smart Chain (BEP20)": "bsc",
};

/** Issuer from the name's last parentheses: "Apple tokenized stock (xStock)" → xStock. */
const issuerOf = (name: string) => name.match(/\(([^)]+)\)\s*$/)?.[1] ?? "";

/** Ticker candidates from a token symbol, per issuer naming (AAPLX, AAPLon, AAPLc, rAAPL, AAPL). */
function tickerCandidates(symbol: string): string[] {
  const out = new Set([symbol]);
  if (/[Xx]$/.test(symbol)) out.add(symbol.slice(0, -1));
  if (/on$/.test(symbol)) out.add(symbol.slice(0, -2));
  if (/c$/.test(symbol)) out.add(symbol.slice(0, -1));
  if (/^r[A-Z]/.test(symbol)) out.add(symbol.slice(1));
  // Only an all-caps remainder is a ticker: "VRTx" is VRT (Vertiv), never VRTX (Vertex).
  return [...out].filter((s) => /^[A-Z][A-Z0-9.]*$/.test(s)).map((s) => s.replace(/\./g, "-"));
}

const firstWord = (s: string) =>
  s
    .toLowerCase()
    .replace(/[^a-z0-9 ]/g, " ")
    .split(/\s+/)
    .find((w) => w.length >= 2 && w !== "the") ?? "";

function readJsonFile<T extends z.ZodType>(file: string, schema: T, fallback: z.infer<T>): z.infer<T> {
  const full = path.join(DIR, file);
  if (!existsSync(full)) return fallback;
  return schema.parse(JSON.parse(readFileSync(full, "utf8")));
}

function writeJsonFile<T extends z.ZodType>(file: string, schema: T, value: z.infer<T>, compact = false): void {
  const data = schema.parse(value);
  mkdirSync(DIR, { recursive: true });
  const body = Array.isArray(data)
    ? `[\n${data.map((r) => JSON.stringify(r)).join(",\n")}\n]\n`
    : compact
      ? `{\n${Object.entries(data as Record<string, unknown>).map(([k, v]) => `${JSON.stringify(k)}: ${JSON.stringify(v)}`).join(",\n")}\n}\n`
      : `${JSON.stringify(data, null, 1)}\n`;
  const full = path.join(DIR, file);
  writeFileSync(`${full}.tmp`, body);
  renameSync(`${full}.tmp`, full);
}

/** "OCCIDENTAL PETROLEUM CORP /DE/" → "Occidental Petroleum Corp". */
function prettyName(title: string): string {
  const clean = title.replace(/\s*\/[A-Z]{1,3}\/?\s*$/, "").replace(/[\s,]+$/, "").trim();
  const keep = new Set(["AT&T", "IBM", "AMD", "PG&E", "NRG", "LLC", "PLC", "USA", "US", "&"]);
  // Shout-case words (3+ capitals, or "CO"/"INC") get normal case; acronyms in `keep` stay.
  return clean
    .split(/\s+/)
    .map((w) => (keep.has(w) || !/^[A-Z][A-Z.,]+$/.test(w) || (w.length < 3 && !/^(CO|INC)\b/.test(w)) ? w : w.charAt(0) + w.slice(1).toLowerCase()))
    .join(" ");
}

/** A share count that moved this much in a year is a split (or a merger). */
function splitLikelyOf(f: Fundamentals | null): boolean {
  const change = f?.sharesYearAgo ? f.shares / f.sharesYearAgo - 1 : null;
  return change !== null && (change > 0.5 || change < -0.35);
}

async function main() {
  loadEnv();
  const key = process.env.CMC_API_KEY;
  if (!key) throw new Error("CMC_API_KEY is not set");
  const cmcHeaders = { "X-CMC_PRO_API_KEY": key, Accept: "application/json" };
  const now = new Date();
  const today = toDay(now);

  // 1. Tokenized stocks listed on CoinMarketCap (map is free: 0 credits).
  const tokens: z.infer<typeof CmcMapSchema>["data"] = [];
  for (let start = 1; start < 50_000; start += 5000) {
    const page = await fetchJson(`https://pro-api.coinmarketcap.com/v1/cryptocurrency/map?listing_status=active&limit=5000&start=${start}`, CmcMapSchema, {
      label: "CoinMarketCap map",
      headers: cmcHeaders,
      retries: 2,
    });
    tokens.push(...page.data.filter((m) => /tokenized stock/i.test(m.name) && !/^wrapped /i.test(m.name)));
    if (page.data.length < 5000) break;
  }

  // 2. Match each token to an SEC filer: the ticker exists and the company name agrees, or two issuers agree.
  const sec = await secTickers();
  const groups = new Map<string, { tk: (typeof tokens)[number]; word: string; nameOk: boolean }[]>();
  for (const tk of tokens) {
    for (const ticker of tickerCandidates(tk.symbol)) {
      const filer = sec.get(ticker);
      if (!filer) continue;
      const word = firstWord(tk.name.replace(/\s*tokenized stock.*$/i, ""));
      groups.set(ticker, [...(groups.get(ticker) ?? []), { tk, word, nameOk: word !== "" && word === firstWord(filer.title) }]);
      break;
    }
  }
  // A token counts when its name matches the SEC filer, or matches the name of a token that does.
  // With no name match at all (e.g. "AMD" vs "Advanced Micro Devices"), two issuers using the same name suffice.
  const matched: [string, { tokens: typeof tokens }][] = [];
  for (const [ticker, list] of groups) {
    const verified = new Set(list.filter((x) => x.nameOk).map((x) => x.word));
    let kept = list.filter((x) => verified.has(x.word));
    if (!kept.length) {
      const words = new Map<string, Set<string>>();
      for (const x of list) words.set(x.word, (words.get(x.word) ?? new Set()).add(issuerOf(x.tk.name)));
      const [word, issuers] = [...words].sort((a, b) => b[1].size - a[1].size)[0] ?? ["", new Set()];
      if (issuers.size >= 2) kept = list.filter((x) => x.word === word);
    }
    if (kept.length) matched.push([ticker, { tokens: kept.map((x) => x.tk) }]);
  }
  console.log(`tokenized stocks ${tokens.length} · companies matched ${matched.length}`);

  // 3. Prices of every matched token (100 ids per credit), then the most traded token per company.
  const quotes = new Map<number, z.infer<typeof CmcQuoteSchema>["data"][number]["quote"][number]>();
  const ids = matched.flatMap(([, v]) => v.tokens.map((t) => t.id));
  for (let i = 0; i < ids.length; i += 100) {
    const res = await fetchJson(`https://pro-api.coinmarketcap.com/v3/cryptocurrency/quotes/latest?id=${ids.slice(i, i + 100).join(",")}`, CmcQuoteSchema, {
      label: "CoinMarketCap quotes/latest (stocks)",
      headers: cmcHeaders,
      retries: 2,
    });
    for (const q of res.data) {
      const usd = q.quote.find((x) => x.symbol === "USD");
      if (usd) quotes.set(q.id, usd);
    }
  }

  // 4. SEC figures: cached, refreshed weekly, a bounded number of companies per run.
  const cache: SecCache = readJsonFile("stocks_sec.json", SecCacheSchema, {});
  const stale = (cik: number) => {
    const c = cache[cik];
    return !c || Date.parse(c.checkedAt) < now.getTime() - SEC_REFRESH_DAYS * 86_400_000;
  };
  const queue = matched
    .map(([ticker]) => sec.get(ticker)!.cik)
    .filter((cik, i, all) => all.indexOf(cik) === i && stale(cik))
    .sort((a, b) => (cache[a]?.checkedAt ?? "").localeCompare(cache[b]?.checkedAt ?? ""))
    .slice(0, SEC_PER_RUN);
  let loaded = 0;
  for (const cik of queue) {
    try {
      const sub = await secSubmissions(cik);
      const sic = sub.sic ? Number(sub.sic) : null;
      // Finance, insurance and real estate are left out: no need to download their figures.
      const fundamentals = sectorForSic(sic) === null ? null : extractFundamentals(await secCompanyFacts(cik));
      cache[cik] = { checkedAt: now.toISOString(), sic, fundamentals };
      loaded++;
    } catch (e) {
      console.warn(`SEC ${cik}: ${String(e)}`);
    }
  }
  console.log(`SEC: refreshed ${loaded} of ${queue.length} queued (${Object.keys(cache).length} cached)`);

  // 5. Build rows.
  type Row = Omit<StockItem, "valuationScore" | "valuation" | "sectorPeers" | "bases" | "status" | "spark" | "logo"> & {
    tokens: typeof tokens;
    logoTokenId: number;
  };
  const rows: Row[] = [];
  const excluded: z.infer<typeof StockOpportunitiesSchema>["excluded"] = [];
  const seenCik = new Set<number>();
  for (const [ticker, v] of matched) {
    const filer = sec.get(ticker)!;
    if (seenCik.has(filer.cik)) continue; // GOOGL and GOOG are the same company
    const c = cache[filer.cik];
    if (!c) continue; // not loaded yet: a later run picks it up
    seenCik.add(filer.cik);
    // Price: issuers can disagree after a stock split (some keep the old price and change how many
    // shares a token stands for). Use the price most tokens agree on, from the most traded of them.
    const traded = v.tokens
      .map((t) => ({ t, q: quotes.get(t.id) }))
      .filter((x) => (x.q?.price ?? 0) > 0 && (x.q?.volume_24h ?? 0) >= MIN_TOKEN_VOLUME)
      .sort((a, b) => (b.q!.volume_24h ?? 0) - (a.q!.volume_24h ?? 0));
    const prices = traded.map((x) => x.q!.price!).sort((a, b) => a - b);
    const median = prices.length ? prices[Math.floor((prices.length - 1) / 2)] : 0;
    const agreeing = traded.filter((x) => Math.abs(x.q!.price! / median - 1) <= PRICE_TOLERANCE);
    const issuersAgreeing = new Set(agreeing.map((x) => issuerOf(x.t.name))).size;
    // Two tokens that disagree with no split in sight: the most traded one.
    const best = agreeing[0] ?? (!splitLikelyOf(c.fundamentals) && prices.length === 2 ? traded[0] : undefined);
    const f = c.fundamentals;
    const sector = sectorForSic(c.sic);
    const sharesChange = f?.sharesYearAgo ? f.shares / f.sharesYearAgo - 1 : null;
    // After a split only a price two issuers confirm is trusted.
    const splitLikely = splitLikelyOf(f);
    // Traded tokens far from the chosen price with no split in the SEC data: a split the filings do
    // not show yet (Sandisk: $87 at four issuers, $700 at two). Which side is right is unknown.
    const pendingSplit =
      !splitLikely &&
      best !== undefined &&
      traded.some((x) => (x.q!.volume_24h ?? 0) > 0 && Math.max(x.q!.price! / best.q!.price!, best.q!.price! / x.q!.price!) > 1.5);
    const price = best?.q?.price ?? 0;
    const marketCap = f ? price * f.shares : 0;
    const reasons: z.infer<typeof StockOpportunitiesSchema>["excluded"][number]["reasons"] = [];
    if (sector === null) reasons.push("financial");
    else if (!f) reasons.push("noData");
    else if (!best || pendingSplit || (splitLikely && issuersAgreeing < 2) || (prices.length >= 3 && agreeing.length * 2 <= prices.length)) reasons.push("priceCheck");
    else {
      if (Date.parse(f.periodEnd) < now.getTime() - STOCK_RULES.maxReportAgeDays * 86_400_000) reasons.push("stale");
      if (marketCap < STOCK_RULES.minMarketCap) reasons.push("marketCap");
    }
    if (reasons.length || !f || sector === null || !best) {
      if (!reasons.includes("marketCap")) excluded.push({ id: ticker, name: prettyName(filer.title), reasons });
      continue;
    }
    const fcf = f.operatingCashFlow - f.capex;
    const ebitda = f.operatingIncome !== null && f.depreciation !== null ? f.operatingIncome + f.depreciation : f.operatingIncome;
    const netDebt = f.debt - f.cash;
    const ev = marketCap + netDebt;
    const positive = (v2: number | null) => (v2 !== null && v2 > 0 ? v2 : null);
    // Logo: Ondo's icon is the plain company mark; otherwise the most traded token's.
    const ondo = v.tokens.find((t) => issuerOf(t.name) === "Ondo");
    rows.push({
      id: ticker,
      name: prettyName(filer.title),
      cik: filer.cik,
      sector,
      token: { cmcId: best.t.id, symbol: best.t.symbol, issuer: issuerOf(best.t.name) },
      price,
      change24hPct: best.q!.percent_change_24h ?? null,
      marketCap,
      enterpriseValue: ev,
      periodEnd: f.periodEnd,
      revenue: Math.max(0, f.revenue),
      revenueGrowth: f.revenuePrevYear && f.revenuePrevYear > 0 ? f.revenue / f.revenuePrevYear - 1 : null,
      netIncome: f.netIncome,
      netMargin: f.revenue > 0 ? f.netIncome / f.revenue : 0,
      freeCashFlow: fcf,
      ebitda,
      netDebt,
      netDebtEbitda: ebitda !== null && ebitda > 0 ? netDebt / ebitda : null,
      dividends: Math.max(0, f.dividends),
      buybacks: Math.max(0, f.buybacks),
      shareholderYield: (Math.max(0, f.dividends) + Math.max(0, f.buybacks)) / marketCap,
      sharesChange1y: splitLikely ? null : sharesChange,
      pe: positive(f.netIncome) ? marketCap / f.netIncome : null,
      evEbitda: positive(ebitda) && ev > 0 ? ev / (ebitda as number) : null,
      pFcf: positive(fcf) ? marketCap / fcf : null,
      tokens: v.tokens,
      logoTokenId: (ondo ?? best.t).id,
    });
  }
  rows.sort((a, b) => b.marketCap - a.marketCap);
  const universe = rows.slice(0, STOCK_RULES.maxUniverse);

  // 6. Logos (CMC info: 100 ids per credit), saved once under data/opportunities/logos.
  const logoDir = path.join(DIR, "logos");
  mkdirSync(logoDir, { recursive: true });
  const logoFile = (ticker: string) => `stock-${ticker.replace(/[^A-Z0-9-]/gi, "_")}.png`;
  const needLogo = universe.filter((r) => !existsSync(path.join(logoDir, logoFile(r.id))));
  for (let i = 0; i < needLogo.length; i += 100) {
    const batch = needLogo.slice(i, i + 100);
    try {
      const info = await fetchJson(`https://pro-api.coinmarketcap.com/v2/cryptocurrency/info?id=${batch.map((r) => r.logoTokenId).join(",")}&aux=logo`, CmcInfoSchema, {
        label: "CoinMarketCap info (logos)",
        headers: cmcHeaders,
        retries: 1,
      });
      await Promise.all(
        batch.map(async (r) => {
          const url = info.data[String(r.logoTokenId)]?.logo;
          if (!url?.startsWith("https://s2.coinmarketcap.com/")) return;
          const res = await fetch(url, { signal: AbortSignal.timeout(30_000) });
          if (res.ok && (res.headers.get("content-type") ?? "").startsWith("image/png"))
            writeFileSync(path.join(logoDir, logoFile(r.id)), Buffer.from(await res.arrayBuffer()));
        }),
      );
    } catch (e) {
      console.warn(`stock logos: ${String(e).replaceAll(key, "***")}`);
    }
  }

  // 7. Hourly token prices of the last 24 h from DefiLlama: the series with the most points per company.
  const spark = new Map<string, number[]>();
  const coinOf = new Map<string, string>();
  for (const r of universe) {
    for (const t of r.tokens) {
      const chain = t.platform ? LLAMA_CHAIN[t.platform.name] : undefined;
      if (chain) coinOf.set(`${chain}:${t.platform!.token_address}`.toLowerCase(), r.id);
    }
  }
  const chart = async (coins: string[]) => {
    const res = await fetchJson(`https://coins.llama.fi/chart/${coins.join(",")}?span=24&period=1h`, ChartSchema, { label: "DefiLlama coins chart (stocks)", retries: 1 });
    for (const [k, v] of Object.entries(res.coins)) {
      const ticker = coinOf.get(k.toLowerCase());
      const prices = v.prices.map((p) => p.price);
      if (ticker && prices.length > (spark.get(ticker)?.length ?? 0)) spark.set(ticker, prices);
    }
  };
  const coins = [...coinOf.keys()];
  for (let i = 0; i < coins.length; i += 20) {
    const batch = coins.slice(i, i + 20);
    try {
      await chart(batch);
    } catch {
      for (const coin of batch) await chart([coin]).catch(() => undefined);
    }
  }

  // 8. Valuation: percentile of P/E, EV/EBITDA and P/FCF among sector peers (or the whole universe).
  const bySector = new Map<string, Row[]>();
  for (const r of universe) bySector.set(r.sector, [...(bySector.get(r.sector) ?? []), r]);
  const values = (list: Row[], k: "pe" | "evEbitda" | "pFcf") => list.map((r) => r[k]).filter((v): v is number => v !== null);

  const items: StockItem[] = universe.map((r) => {
    const sectorRows = bySector.get(r.sector) ?? [];
    const peers = sectorRows.length >= STOCK_RULES.minSectorPeers ? sectorRows : universe;
    const scores = (["pe", "evEbitda", "pFcf"] as const)
      .map((k) => (r[k] !== null ? percentileRank(r[k] as number, values(peers, k)) : null))
      .filter((s): s is number => s !== null);
    // A company without positive earnings or cash flow is never cheap: those multiples count as the worst.
    const valuationScore = scores.length ? (scores.reduce((a, b) => a + b, 0) + (3 - scores.length) * 100) / 3 : null;
    const bases = {
      profit: r.netIncome > 0 && r.freeCashFlow > 0,
      shareholder: r.shareholderYield >= STOCK_RULES.minShareholderYield || (r.sharesChange1y !== null && r.sharesChange1y <= -STOCK_RULES.minShareReduction),
      debt: r.netDebt <= 0 || (r.netDebtEbitda !== null && r.netDebtEbitda < STOCK_RULES.maxNetDebtEbitda),
      cheap: valuationScore !== null && valuationScore <= STOCK_RULES.maxCheapScore && r.pe !== null && r.pe <= STOCK_RULES.maxCheapPe,
    };
    const { tokens: _t, logoTokenId: _l, ...rest } = r;
    void _t;
    void _l;
    return {
      ...rest,
      logo: existsSync(path.join(logoDir, logoFile(r.id))) ? `/opp-logos/${logoFile(r.id)}` : null,
      spark: spark.get(r.id) ?? [],
      valuationScore,
      valuation: valuationFor(valuationScore),
      sectorPeers: peers === universe ? 0 : peers.length,
      bases,
      status: statusFor(bases),
    };
  });

  const history = readJsonFile("stocks_history.json", OpportunityHistorySchema, []).filter((h) => h.date !== today);
  history.push({ date: today, hot: items.filter((i) => i.status === "hot").map((i) => i.id), near: items.filter((i) => i.status === "near").map((i) => i.id) });

  writeJsonFile("stocks_sec.json", SecCacheSchema, cache, true);
  writeJsonFile("stocks.json", StockOpportunitiesSchema, {
    updatedAt: now.toISOString(),
    date: today,
    candidates: matched.length,
    items,
    excluded: excluded.sort((a, b) => a.id.localeCompare(b.id)),
  });
  writeJsonFile("stocks_history.json", OpportunityHistorySchema, history.filter((h) => h.date >= addDays(today, -HISTORY_DAYS)));
  const seen = readJsonFile("stocks_seen.json", StockSeenSchema, {});
  for (const item of items) seen[item.id] = { lastSeen: today, item: { ...item, spark: [] } };
  writeJsonFile("stocks_seen.json", StockSeenSchema, seen, true);

  const count = (s: string) => items.filter((i) => i.status === s).length;
  console.log(`stocks ${items.length} · hot ${count("hot")} · near ${count("near")} · watch ${count("watch")} · excluded ${excluded.length} · with 24 h line ${spark.size}`);
}

main().catch((e: unknown) => {
  console.error(String(e).replaceAll(process.env.CMC_API_KEY ?? "\u0000", "***"));
  process.exit(1);
});
