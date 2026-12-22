/**
 * Data for the "Today" home page: what each coin burned on its last closed day, the day's
 * highlights and the upcoming events (estimated from the cadence measured in the data). Server-only.
 */
import { enabledTokens, type TokenConfig } from "@/tokens";
import { loadTokenData } from "./data";
import { buildDeflationRanking, supplyBalanceFor, type DeflationRow } from "./supply-compare";

export interface TodayCoin {
  id: string;
  symbol: string;
  name: string;
  color: string;
  logo?: string;
  /** "burn": tokens burned; "buyback": tokens bought back and kept (JUP); "reserve": LINK. */
  kind: "burn" | "buyback" | "reserve";
  /** Last closed day with data for this coin. */
  date: string;
  amount: number;
  usd: number;
  /** % change vs the day before, when both days have data. */
  changePct: number | null;
  /** Last 7 days, in USD at each day's price. */
  week: number;
  /** Last 30 days, tokens per day (oldest first), for the sparkline. */
  spark: number[];
  price: number;
  priceChange24hPct: number | null;
  /** Burns arrive in batches (CAKE weekly): a single day says little. */
  batched: boolean;
  /**
   * CAKE: the weekly burn is gross (mostly emission never handed out), so amount/usd hold the net
   * drop in supply per week (burn minus issuance, averaged over the last year) and this keeps the
   * gross burn of the last weekly batch.
   */
  gross: { amount: number; usd: number } | null;
  /** Last day with a burn (or buyback), for coins that do not burn every day. */
  lastBurn: { date: string; amount: number; usd: number } | null;
}

export interface TodayEvent {
  id: string;
  tokenId: string | null;
  symbol: string | null;
  color: string | null;
  logo?: string;
  /** Best estimate of the date (YYYY-MM-DD). */
  date: string;
  /** Measured from the coin's own past cadence, not announced. */
  estimated: boolean;
  /** i18n key under today.events and its values. */
  kind: "cakeWeekly" | "asterBiweekly" | "bnbQuarterly" | "hypeUnlock" | "yearReset";
  values: Record<string, string | number>;
}

export interface TodayData {
  asOf: string;
  coins: TodayCoin[];
  totalUsd: number;
  totalWeekUsd: number;
  burningCoins: number;
  ranking: { year: number; rows: DeflationRow[] };
  events: TodayEvent[];
}

const DAY = 86_400_000;
const addDays = (d: string, n: number) => new Date(Date.parse(`${d}T00:00:00Z`) + n * DAY).toISOString().slice(0, 10);
const sum = (xs: number[]) => xs.reduce((a, b) => a + b, 0);

function coinFor(token: TokenConfig): TodayCoin {
  const data = loadTokenData(token.id);
  const price = new Map(data.prices.map((p) => [p.date, p.price]));
  const base = {
    id: token.id,
    symbol: token.symbol,
    name: token.name,
    color: token.brandColor,
    logo: token.logo,
    price: data.market.price,
    priceChange24hPct: data.market.priceChange24hPct,
    batched: token.burn.indexer === "bep20-mint-burn",
  };
  const last = data.kpis.asOfDay;

  // JUP: the daily action is the Litterbox buyback (USD from DefiLlama ÷ that day's price).
  if (token.burn.indexer === "spl-buyback-trust") {
    const rows = data.protocol.filter((r) => r.buybacks != null && r.buybacks > 0 && price.has(r.date));
    const lastRow = rows.at(-1);
    const prev = rows.at(-2);
    const tokens = (r: (typeof rows)[number]) => (r.buybacks as number) / (price.get(r.date) as number);
    const byDate = new Map(rows.map((r) => [r.date, tokens(r)]));
    const end = lastRow?.date ?? last;
    return {
      ...base,
      kind: "buyback",
      date: end,
      amount: lastRow ? tokens(lastRow) : 0,
      usd: lastRow?.buybacks ?? 0,
      changePct: lastRow && prev && prev.buybacks ? ((lastRow.buybacks! - prev.buybacks) / prev.buybacks) * 100 : null,
      week: sum(rows.filter((r) => r.date > addDays(end, -7)).map((r) => r.buybacks as number)),
      spark: Array.from({ length: 30 }, (_, i) => byDate.get(addDays(end, i - 29)) ?? 0),
      lastBurn: null,
      gross: null,
    };
  }

  const prog = data.burns.filter((b) => b.type === "programmatic" || token.burn.indexer === "bep20-burn-address");
  const byDate = new Map<string, number>();
  for (const b of prog) byDate.set(b.date, (byDate.get(b.date) ?? 0) + (b.amount ?? 0));
  // BNB's quarterly Auto-Burns are real burns of the day they happen.
  if (token.burn.indexer === "bep20-burn-address" || token.id === "bnb") {
    for (const b of data.burns) if (b.type === "one_time" && b.date > "2026-01-01") byDate.set(b.date, (byDate.get(b.date) ?? 0) + (b.amount ?? 0));
  }
  const usdOf = (d: string) => (byDate.get(d) ?? 0) * (price.get(d) ?? data.market.price);
  const ld = data.kpis.burn.lastDay;
  const lastDate = [...byDate.entries()].filter(([d, v]) => v >= 1 && d <= last).map(([d]) => d).sort().at(-1);
  const lastBurn = lastDate ? { date: lastDate, amount: byDate.get(lastDate) ?? 0, usd: usdOf(lastDate) } : null;

  // CAKE: the net weekly drop in supply, averaged over the last year (single weeks swing with
  // the timing of emission mints). The gross weekly burn is kept apart.
  if (base.batched) {
    const windows = supplyBalanceFor(token, data)?.windows ?? [];
    const w = windows.find((x) => x.key === "1y") ?? windows.at(-1);
    const netWeek = w ? -w.net * 7 : 0;
    return {
      ...base,
      kind: "burn",
      date: lastBurn?.date ?? ld.date,
      amount: netWeek,
      usd: netWeek * data.market.price,
      changePct: null,
      week: netWeek * data.market.price,
      spark: Array.from({ length: 30 }, (_, i) => byDate.get(addDays(last, i - 29)) ?? 0),
      lastBurn: null,
      gross: lastBurn ? { amount: lastBurn.amount, usd: lastBurn.usd } : null,
    };
  }

  return {
    ...base,
    kind: token.burn.indexer === "erc20-reserve" ? "reserve" : "burn",
    date: ld.date,
    amount: ld.amount,
    usd: ld.usd ?? ld.amount * data.market.price,
    changePct: ld.change?.pct ?? null,
    week: sum(Array.from({ length: 7 }, (_, i) => usdOf(addDays(last, -i)))),
    spark: Array.from({ length: 30 }, (_, i) => byDate.get(addDays(last, i - 29)) ?? 0),
    lastBurn,
    gross: null,
  };
}

/** Next date after `last` following a fixed cadence, the first one that is today or later. */
function nextOnCadence(last: string, every: number, today: string): string {
  let d = addDays(last, every);
  while (d < today) d = addDays(d, every);
  return d;
}

function buildEvents(today: string): TodayEvent[] {
  const events: TodayEvent[] = [];
  const tokens = new Map(enabledTokens().map((t) => [t.id, t]));
  const meta = (id: string) => {
    const t = tokens.get(id)!;
    return { tokenId: id, symbol: t.symbol, color: t.brandColor, logo: t.logo };
  };

  // CAKE: weekly burn (≥ 2% of supply in a day marks it in the mint/burn rows).
  if (tokens.has("cake")) {
    const d = loadTokenData("cake");
    const rows = (d.supplyDaily ?? []).filter((r) => r.burned != null && r.burned >= d.market.circulatingSupply * 0.02);
    const lastBurn = rows.at(-1);
    if (lastBurn) {
      events.push({
        id: "cake-weekly",
        ...meta("cake"),
        date: nextOnCadence(lastBurn.date, 7, today),
        estimated: true,
        kind: "cakeWeekly",
        values: { amount: Math.round(lastBurn.burned as number) },
      });
    }
  }

  // ASTER: regular burns every 14 days (≥ 1M ASTER); extraordinary ones in between are skipped.
  if (tokens.has("aster")) {
    const d = loadTokenData("aster");
    const big = d.burns.filter((b) => (b.amount ?? 0) >= 1_000_000).map((b) => b.date).sort();
    const regular = big.filter((day, i) => i === 0 || Math.round((Date.parse(day) - Date.parse(big[i - 1])) / DAY) >= 12);
    const lastRegular = regular.at(-1);
    if (lastRegular) {
      events.push({ id: "aster-biweekly", ...meta("aster"), date: nextOnCadence(lastRegular, 14, today), estimated: true, kind: "asterBiweekly", values: {} });
    }
  }

  // BNB: quarterly Auto-Burn; next one about a quarter after the last.
  if (tokens.has("bnb")) {
    const d = loadTokenData("bnb");
    const autos = d.burns.filter((b) => b.type === "one_time").map((b) => ({ date: b.date, amount: b.amount ?? 0 })).sort((a, b) => a.date.localeCompare(b.date));
    const lastAuto = autos.at(-1);
    if (lastAuto) {
      events.push({
        id: "bnb-quarterly",
        ...meta("bnb"),
        date: nextOnCadence(lastAuto.date, 91, today),
        estimated: true,
        kind: "bnbQuarterly",
        values: { amount: Math.round(lastAuto.amount) },
      });
    }
  }

  // HYPE: next monthly unlock of the core contributors' wallet, from the measured pattern.
  if (tokens.has("hype")) {
    const up = loadTokenData("hype").unlocks?.upcoming.find((u) => u.median != null && u.estimatedDate >= today);
    if (up) events.push({ id: "hype-unlock", ...meta("hype"), date: up.estimatedDate, estimated: true, kind: "hypeUnlock", values: { amount: Math.round(up.median as number) } });
  }

  // The yearly ranking starts over.
  const nextYear = Number(today.slice(0, 4)) + 1;
  events.push({ id: "year-reset", tokenId: null, symbol: null, color: null, date: `${nextYear}-01-01`, estimated: false, kind: "yearReset", values: { year: nextYear } });

  return events.sort((a, b) => a.date.localeCompare(b.date));
}

export function buildToday(): TodayData {
  const tokens = enabledTokens();
  // SYRUP is not burned and buys back once a month: it has no burn of the day to show.
  const coins = tokens.filter((t) => t.burn.indexer !== "erc20-monthly-buyback").map(coinFor);
  const counted = coins.filter((c) => c.kind !== "reserve");
  // CAKE shows a weekly net average, not the burn of a day: it keeps its place in the list and the
  // podium, but is left out of the day's USD totals.
  const net = counted.filter((c) => !c.batched);
  const asOf = tokens.map((t) => loadTokenData(t.id).meta.updatedAt.market).sort().at(-1) ?? new Date().toISOString();
  const today = asOf.slice(0, 10);
  const ranking = buildDeflationRanking();
  return {
    asOf,
    coins: counted.sort((a, b) => b.usd - a.usd),
    totalUsd: sum(net.map((c) => c.usd)),
    totalWeekUsd: sum(net.map((c) => c.week)),
    burningCoins: net.filter((c) => c.usd > 1).length,
    ranking: { year: ranking.year, rows: ranking.ranked },
    events: buildEvents(today),
  };
}
