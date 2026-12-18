/**
 * Premium channel posts (phase P1). Runs after the data steps of every robot run and posts what is new:
 * - whale alerts (every run): moves that pass `isAlert`, not posted before, grouped per coin with a signal;
 * - daily (once per new full UTC day of burn data): whale recap, market summary, burns and buybacks (top 3, then the
 *   rest), the DefiBlaze Agent (3 HOT companies, different ones each day) and important world news (Wikipedia);
 * - company reports (when they appear): a HOT company (all four Radar bases) whose SEC filing brought a new period;
 * - weekly (Mondays, from the first run of the day): HOT tokens and companies, and what whales accumulated.
 * Secrets: TELEGRAM_BOT_TOKEN and TELEGRAM_CHAT_ID (the private channel). Without them nothing is sent and nothing is
 * recorded. The first run with them only records what exists, so the channel does not get a backlog.
 * State: data/telegram/state.json (ids and dates of what was posted; nothing personal).
 * Usage: npm run telegram:post            (send)
 *        npm run telegram:post -- --dry   (print every message as it would look today; sends and records nothing)
 */
import { z } from "zod";
import { loadEnv, optionalEnv } from "./lib/env";
import { readData, writeData } from "./lib/io";
import { agentMessage, burnsMessage, isAlert, marketMessage, newsMessage, pickAgentCompanies, sendMessage, stockReportMessage, weeklyMessage, whaleAlertsMessage, whaleDailyMessage, type FlowNet, type TokenDay } from "./lib/telegram";
import { fetchNews, newsPageUrl, pickNews } from "./lib/news";
import { KpisSchema, ProtocolDailySchema } from "../src/lib/schemas";
import { CryptoOpportunitiesSchema, OpportunityHistorySchema, StockOpportunitiesSchema, movesWithin } from "../src/lib/opportunities";
import { loadWhales } from "../src/lib/whales-data";
import { weeklyAccumulation } from "../src/lib/whales-weekly";

const DAY = 86400_000;
/** Moves older than this are never alerted (a late robot run would otherwise post stale news). */
const ALERT_MAX_AGE = 12 * 3600_000;
const KEEP_POSTED = 3_000;

const StateSchema = z.object({
  postedMoves: z.array(z.string()),
  lastDaily: z.string().nullable(),
  lastWeekly: z.string().nullable(),
  stockPeriods: z.record(z.string(), z.string()),
  /** Company id → last day it was in the DefiBlaze Agent message (so each day shows different ones). */
  agentShown: z.record(z.string(), z.string()).default({}),
  updatedAt: z.string(),
});
type State = z.infer<typeof StateSchema>;

/** Tokens in the daily message: what each one does with fees (LINK keeps a reserve and has no burn: left out). */
const TOKENS: { slug: string; symbol: string; label: TokenDay["label"] }[] = [
  { slug: "eth", symbol: "ETH", label: "burn" },
  { slug: "bnb", symbol: "BNB", label: "burn" },
  { slug: "sol", symbol: "SOL", label: "burn" },
  { slug: "uni", symbol: "UNI", label: "burn" },
  { slug: "cake", symbol: "CAKE", label: "burn" },
  { slug: "hype", symbol: "HYPE", label: "fund" },
  { slug: "pump", symbol: "PUMP", label: "buyback" },
  { slug: "jup", symbol: "JUP", label: "buyback" },
  { slug: "aster", symbol: "ASTER", label: "buyback" },
  { slug: "sky", symbol: "SKY", label: "buyback" },
];

function tokenDays(): { day: string | null; rows: TokenDay[] } {
  const days: string[] = [];
  const rows: TokenDay[] = [];
  for (const t of TOKENS) {
    const k = readData(t.slug, "kpis.json", KpisSchema);
    if (!k) continue;
    days.push(k.asOfDay);
    const last = k.burn.lastDay;
    // Under US$1,000 is left out (JUP's Litterbox burns a few cents some days).
    if (last && last.usd !== null && last.usd >= 1_000) {
      rows.push({ ...t, amount: last.amount, usd: last.usd, changePct: last.change?.pct ?? null });
      continue;
    }
    // No burn that day: the buyback in dollars, when the protocol data has it (amount in tokens is not known).
    const p = readData(t.slug, "protocol_daily.json", ProtocolDailySchema)?.find((r) => r.date === k.asOfDay);
    const bought = p?.buybacks ?? null;
    if (bought && bought >= 1_000) rows.push({ ...t, label: "buyback", amount: null, usd: bought, changePct: null });
  }
  return { day: days.sort().pop() ?? null, rows };
}

/** Net exchange flows of the latest day in the flows file (the daily snapshot keeps the current day). */
function latestFlows(): FlowNet[] {
  const all = loadWhales().flows;
  const day = all.map((f) => f.date).sort().pop();
  const by = new Map<string, number>();
  for (const f of all) if (f.date === day) by.set(f.asset, (by.get(f.asset) ?? 0) + f.inUsd - f.outUsd);
  return [...by].map(([asset, netUsd]) => ({ asset, netUsd }));
}

function radarChanges(history: z.infer<typeof OpportunityHistorySchema> | null): { in: string[]; out: string[] } {
  if (!history || history.length < 2) return { in: [], out: [] };
  const m = movesWithin(history, 1);
  return { in: m.entered, out: m.left };
}

function isoMonday(now: Date): string | null {
  return now.getUTCDay() === 1 ? now.toISOString().slice(0, 10) : null;
}

async function main(): Promise<void> {
  loadEnv();
  const dry = process.argv.includes("--dry");
  const token = optionalEnv("TELEGRAM_BOT_TOKEN");
  const chat = optionalEnv("TELEGRAM_CHAT_ID");
  if (!dry && (!token || !chat)) {
    console.log("TELEGRAM_BOT_TOKEN or TELEGRAM_CHAT_ID not set: nothing sent.");
    return;
  }
  const now = new Date();
  const prev = readData("telegram", "state.json", StateSchema);
  const first = !prev && !dry;
  const state: State = prev ?? { postedMoves: [], lastDaily: null, lastWeekly: null, stockPeriods: {}, agentShown: {}, updatedAt: now.toISOString() };
  const out: { kind: string; text: string }[] = [];

  // Whale alerts.
  const whales = loadWhales();
  const posted = new Set(state.postedMoves);
  const fresh = whales.moves.filter((m) => isAlert(m) && !posted.has(m.id) && now.getTime() - Date.parse(m.time) <= (dry ? DAY : ALERT_MAX_AGE));
  const alert = whaleAlertsMessage(fresh);
  if (alert) out.push({ kind: "whales", text: alert });
  const alertIds = whales.moves.filter(isAlert).map((m) => m.id);

  // Daily: whale recap, market summary, burns and buybacks, the DefiBlaze Agent, world news.
  const { day, rows } = tokenDays();
  const crypto = readData("opportunities", "crypto.json", CryptoOpportunitiesSchema);
  const stocks = readData("opportunities", "stocks.json", StockOpportunitiesSchema);
  let agentPicked: string[] = [];
  if (day && (dry || state.lastDaily !== day)) {
    const recap = whaleDailyMessage(day, whales.moves);
    if (recap) out.push({ kind: "whale recap", text: recap });
    const cryptoMoves = radarChanges(readData("opportunities", "crypto_history.json", OpportunityHistorySchema));
    const stockMoves = radarChanges(readData("opportunities", "stocks_history.json", OpportunityHistorySchema));
    const symbol = new Map((crypto?.items ?? []).map((i) => [i.id, i.symbol]));
    out.push({
      kind: "market",
      text: marketMessage({
        day,
        movers: (crypto?.items ?? []).filter((i) => i.change24hPct !== null).map((i) => ({ symbol: i.symbol, change24hPct: i.change24hPct as number })),
        flows: latestFlows(),
        hotCryptoIn: cryptoMoves.in.map((id) => symbol.get(id) ?? id),
        hotCryptoOut: cryptoMoves.out.map((id) => symbol.get(id) ?? id),
        hotStocksIn: stockMoves.in,
        hotStocksOut: stockMoves.out,
      }),
    });
    const burns = burnsMessage(day, rows);
    if (burns) out.push({ kind: "burns", text: burns });
    const picked = pickAgentCompanies((stocks?.items ?? []).filter((s) => s.status === "hot"), state.agentShown);
    const agent = agentMessage(picked);
    if (agent) out.push({ kind: "agent", text: agent });
    agentPicked = picked.map((s) => s.id);
    try {
      const news = newsMessage(day, pickNews(await fetchNews(day)), newsPageUrl(day));
      if (news) out.push({ kind: "news", text: news });
    } catch (e) {
      // News is a bonus: a Wikipedia hiccup must not stop the rest.
      console.warn("News skipped: " + (e instanceof Error ? e.message : String(e)));
    }
  }

  // Company reports: HOT companies with a newer SEC period than last seen.
  const hotStocks = (stocks?.items ?? []).filter((s) => s.status === "hot");
  for (const s of hotStocks) {
    const seen = state.stockPeriods[s.id];
    if (!s.periodEnd || (!dry && (!seen || seen >= s.periodEnd))) continue;
    if (dry && s !== hotStocks[0]) continue;
    out.push({ kind: `report ${s.id}`, text: stockReportMessage({ ...s, periodEnd: s.periodEnd }) });
  }

  // Weekly, on Mondays.
  const monday = isoMonday(now);
  if (dry || (monday && state.lastWeekly !== monday)) {
    const stockHistory = readData("opportunities", "stocks_history.json", OpportunityHistorySchema);
    out.push({
      kind: "weekly",
      text: weeklyMessage({
        hotCrypto: (crypto?.items ?? []).filter((i) => i.status === "hot").map((i) => ({ symbol: i.symbol, name: i.name })),
        hotStocksNew: stockHistory && stockHistory.length > 7 ? movesWithin(stockHistory, 7).entered : [],
        hotStocksCount: hotStocks.length,
        weekly: weeklyAccumulation(whales.moves, now.getTime() - 7 * DAY),
      }),
    });
  }

  if (dry) {
    for (const m of out) console.log(`\n===== ${m.kind} (${m.text.length} chars) =====\n${m.text}`);
    return;
  }

  if (first) {
    console.log(`First run: recording ${alertIds.length} alert moves, day ${day}, ${hotStocks.length} HOT companies; nothing posted.`);
  } else {
    for (const m of out) {
      await sendMessage(token!, chat!, m.text);
      console.log(`Posted ${m.kind} (${m.text.length} chars)`);
      await new Promise((r) => setTimeout(r, 1500));
    }
    if (!out.length) console.log("Nothing new to post.");
  }

  // Record what exists now (also on the first run).
  state.postedMoves = [...new Set([...alertIds.filter((id) => posted.has(id) || fresh.some((m) => m.id === id) || first), ...state.postedMoves])].slice(0, KEEP_POSTED);
  if (day) state.lastDaily = day;
  if (day && !first) for (const id of agentPicked) state.agentShown[id] = day;
  if (monday) state.lastWeekly = monday;
  for (const s of stocks?.items ?? []) if (s.periodEnd) state.stockPeriods[s.id] = s.periodEnd;
  state.updatedAt = now.toISOString();
  writeData("telegram", "state.json", StateSchema, state);
}

main().catch((e) => {
  const token = process.env.TELEGRAM_BOT_TOKEN;
  const msg = e instanceof Error ? e.message : String(e);
  console.error(token ? msg.split(token).join("***") : msg);
  process.exit(1);
});
