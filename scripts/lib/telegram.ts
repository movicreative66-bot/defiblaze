/**
 * Telegram helpers for the Premium channel: sending messages with the Bot API and building the texts from the site's
 * data. Builders are pure (data in, text out) so they can be tested and printed without sending anything.
 * The channel is in English (the user's choice on 2026-12-18).
 * Bot API: https://core.telegram.org/bots/api#sendmessage (HTML parse mode, 4,096 characters a message).
 */
import type { Move, WhaleChain } from "../../src/lib/whales";
import type { Weekly } from "../../src/lib/whales-weekly";
import type { NewsItem } from "./news";

export const SITE = "https://defiblaze.online";
export const DISCLAIMER = "<i>Public data. Not financial advice.</i>";
const MAX_CHARS = 4_000;
const RULE = "━━━━━━━━━━━━━━";

export function esc(s: string): string {
  return s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}

const nf = (digits: number, min = 0) => new Intl.NumberFormat("en-US", { maximumFractionDigits: digits, minimumFractionDigits: min });

/** $1.2M · $361.81B · $950K · $12 */
export function usd(v: number): string {
  const a = Math.abs(v);
  const sign = v < 0 ? "−" : "";
  if (a >= 1e12) return `${sign}$${nf(2).format(a / 1e12)}T`;
  if (a >= 1e9) return `${sign}$${nf(a >= 1e11 ? 1 : 2).format(a / 1e9)}B`;
  if (a >= 1e6) return `${sign}$${nf(a >= 1e8 ? 0 : 1).format(a / 1e6)}M`;
  if (a >= 1e3) return `${sign}$${nf(0).format(a / 1e3)}K`;
  return `${sign}$${nf(a < 10 ? 2 : 0).format(a)}`;
}

/** A share price: $134.04 */
export function price(v: number): string {
  return `$${nf(v >= 1000 ? 0 : 2, v >= 1000 ? 0 : 2).format(v)}`;
}

/** Token amounts: 1,234 · 12.5 · 0.0123 · 1.2M */
export function amount(v: number): string {
  const a = Math.abs(v);
  if (a >= 1e9) return `${nf(2).format(v / 1e9)}B`;
  if (a >= 1e6) return `${nf(2).format(v / 1e6)}M`;
  return nf(a >= 100 ? 0 : a >= 1 ? 2 : 4).format(v);
}

export function pct(v: number | null | undefined): string {
  if (v === null || v === undefined || !Number.isFinite(v)) return "";
  return `${v >= 0 ? "+" : "−"}${nf(1).format(Math.abs(v))}%`;
}

const shortAddr = (a: string) => (a.length > 14 ? `${a.slice(0, 6)}…${a.slice(-4)}` : a);

/** Explorer links (links only, no explorer API), same as the whale portal. */
export const EXPLORERS: Record<WhaleChain, { name: string; tx: string; address: string }> = {
  eth: { name: "Ethereum", tx: "https://etherscan.io/tx/", address: "https://etherscan.io/address/" },
  bsc: { name: "BNB Chain", tx: "https://bscscan.com/tx/", address: "https://bscscan.com/address/" },
  btc: { name: "Bitcoin", tx: "https://mempool.space/tx/", address: "https://mempool.space/address/" },
  sol: { name: "Solana", tx: "https://solscan.io/tx/", address: "https://solscan.io/account/" },
  hype: { name: "Hyperliquid", tx: "https://hyperevmscan.io/tx/", address: "https://hyperevmscan.io/address/" },
  xlm: { name: "Stellar", tx: "https://stellar.expert/explorer/public/tx/", address: "https://stellar.expert/explorer/public/account/" },
};

/** Stablecoins: not counted as a whale buying or selling a coin. */
export const STABLE = new Set(["USDT", "USDC", "DAI", "FDUSD", "USDS", "USDE", "PYUSD"]);
/** Wrapped coins count as their coin. */
const SAME: Record<string, string> = { WETH: "ETH", WBNB: "BNB" };
const coin = (asset: string) => SAME[asset] ?? asset;

/**
 * Which whale moves are worth an alert (calibrated on 2026-12-16 data: about 28 a day):
 * - into or out of an exchange, US$5M or more, not stablecoins, not between two wallets of the same exchange;
 * - wallet to wallet, US$25M or more, not stablecoins, not contracts, not Bitcoin (change to a new address looks
 *   like a payment there, which would flood the channel).
 */
export const ALERT_EXCHANGE_USD = 5e6;
export const ALERT_WALLET_USD = 25e6;

export function isAlert(m: Move): boolean {
  if (STABLE.has(m.asset)) return false;
  if (m.fromExchange && m.fromExchange === m.toExchange) return false;
  if (m.kind === "exchangeIn" || m.kind === "exchangeOut") return m.usd >= ALERT_EXCHANGE_USD;
  if (m.kind === "transfer") return m.chain !== "btc" && !m.fromContract && !m.toContract && m.usd >= ALERT_WALLET_USD;
  return false;
}

/** One coin's whale activity: out of exchanges (possible accumulation), into exchanges (possible selling), between wallets. */
export interface CoinFlow {
  asset: string;
  outAmount: number;
  outUsd: number;
  outWallets: number;
  outExchanges: string[];
  inAmount: number;
  inUsd: number;
  inWallets: number;
  inExchanges: string[];
  moveAmount: number;
  moveUsd: number;
  moves: number;
}

export function coinFlows(moves: Move[]): CoinFlow[] {
  const by = new Map<string, CoinFlow & { outSet: Set<string>; inSet: Set<string>; outEx: Set<string>; inEx: Set<string> }>();
  for (const m of moves) {
    if (STABLE.has(m.asset)) continue;
    if (m.fromExchange && m.fromExchange === m.toExchange) continue;
    const asset = coin(m.asset);
    let f = by.get(asset);
    if (!f) {
      f = { asset, outAmount: 0, outUsd: 0, outWallets: 0, outExchanges: [], inAmount: 0, inUsd: 0, inWallets: 0, inExchanges: [], moveAmount: 0, moveUsd: 0, moves: 0, outSet: new Set(), inSet: new Set(), outEx: new Set(), inEx: new Set() };
      by.set(asset, f);
    }
    if (m.kind === "exchangeOut") {
      f.outAmount += m.amount;
      f.outUsd += m.usd;
      f.outSet.add(m.to);
      if (m.fromExchange) f.outEx.add(m.fromExchange);
    } else if (m.kind === "exchangeIn") {
      f.inAmount += m.amount;
      f.inUsd += m.usd;
      f.inSet.add(m.from);
      if (m.toExchange) f.inEx.add(m.toExchange);
    } else if (m.kind === "transfer") {
      f.moveAmount += m.amount;
      f.moveUsd += m.usd;
      f.moves += 1;
    }
  }
  return [...by.values()]
    .map(({ outSet, inSet, outEx, inEx, ...f }) => ({ ...f, outWallets: outSet.size, inWallets: inSet.size, outExchanges: [...outEx].sort(), inExchanges: [...inEx].sort() }))
    .filter((f) => f.outUsd + f.inUsd + f.moveUsd > 0)
    .sort((a, b) => b.outUsd + b.inUsd + b.moveUsd - (a.outUsd + a.inUsd + a.moveUsd));
}

export type Signal = "accumulating" | "selling" | "mixed" | "moving";

/** Accumulating when withdrawals are at least 1.5× deposits, selling the other way round. */
export function signalOf(outUsd: number, inUsd: number): Signal {
  if (outUsd === 0 && inUsd === 0) return "moving";
  if (outUsd >= inUsd * 1.5) return "accumulating";
  if (inUsd >= outUsd * 1.5) return "selling";
  return "mixed";
}

const SIGNAL_TITLE: Record<Signal, string> = {
  accumulating: "🟢 WHALES ACCUMULATING",
  selling: "🔴 WHALES SELLING",
  mixed: "🟡 WHALES MIXED",
  moving: "🔁 WHALES MOVING",
};

/** Share of withdrawals over all exchange flows, drawn as a 5-block bar: ▰▰▰▱▱ 62% */
export function meter(outUsd: number, inUsd: number): string {
  const total = outUsd + inUsd;
  if (total <= 0) return "";
  const share = outUsd / total;
  const full = Math.round(share * 5);
  return `${"▰".repeat(full)}${"▱".repeat(5 - full)} ${Math.round(share * 100)}% withdrawals`;
}

function meterLine(flows: CoinFlow[]): string | null {
  const out = flows.reduce((s, f) => s + f.outUsd, 0);
  const inn = flows.reduce((s, f) => s + f.inUsd, 0);
  if (out + inn <= 0) return null;
  const sig = signalOf(out, inn);
  const word = { accumulating: "🟢 Accumulation", selling: "🔴 Selling pressure", mixed: "🟡 Balanced", moving: "🔁 Moving" }[sig];
  return `🧭 <b>Whale meter:</b> ${word}\n${meter(out, inn)}`;
}

const wallets = (n: number) => `${n} wallet${n === 1 ? "" : "s"}`;
const listEx = (xs: string[]) => (xs.length ? ` ${xs.length === 1 ? xs[0] : `${xs.slice(0, -1).join(", ")} and ${xs[xs.length - 1]}`}` : "");

/** Grouped alert: one block per coin with its signal, how many wallets moved how much, and the average per wallet. */
export function whaleAlertsMessage(moves: Move[], maxCoins = 8): string | null {
  const flows = coinFlows(moves);
  if (!flows.length) return null;
  const parts = [`🐋 <b>WHALE ALERT</b>`];
  const m = meterLine(flows);
  if (m) parts.push("", m);
  parts.push(RULE);
  for (const f of flows.slice(0, maxCoins)) {
    const a = esc(f.asset);
    const block = [`${SIGNAL_TITLE[signalOf(f.outUsd, f.inUsd)]} · <b>${a}</b>`];
    if (f.outUsd > 0) {
      block.push(`⬆️ ${wallets(f.outWallets)} withdrew <b>${esc(amount(f.outAmount))} ${a}</b> (${usd(f.outUsd)}) from${esc(listEx(f.outExchanges))}`);
      if (f.outWallets > 1) block.push(`   ≈ ${esc(amount(f.outAmount / f.outWallets))} ${a} (${usd(f.outUsd / f.outWallets)}) each`);
    }
    if (f.inUsd > 0) {
      block.push(`⬇️ ${wallets(f.inWallets)} deposited <b>${esc(amount(f.inAmount))} ${a}</b> (${usd(f.inUsd)}) into${esc(listEx(f.inExchanges))}`);
      if (f.inWallets > 1) block.push(`   ≈ ${esc(amount(f.inAmount / f.inWallets))} ${a} (${usd(f.inUsd / f.inWallets)}) each`);
    }
    if (f.moveUsd > 0) block.push(`↔️ ${f.moves} wallet-to-wallet transfer${f.moves === 1 ? "" : "s"}: ${esc(amount(f.moveAmount))} ${a} (${usd(f.moveUsd)})`);
    parts.push("", ...block);
  }
  const more = flows.length - maxCoins;
  if (more > 0) parts.push("", `…and ${more} more coin${more === 1 ? "" : "s"} on the site.`);
  parts.push(RULE, "<i>Withdrawals from exchanges = possible accumulation · deposits = possible selling.</i>", `<a href="${SITE}/en/whales/">All whale moves on DefiBlaze</a>`, DISCLAIMER);
  return fit(parts);
}

/** End-of-day recap: per coin, what whales took out of and put into exchanges that day, and the net. */
export function whaleDailyMessage(day: string, moves: Move[], maxCoins = 6): string | null {
  const ofDay = moves.filter((m) => m.time.slice(0, 10) === day && (m.kind === "exchangeIn" || m.kind === "exchangeOut"));
  const flows = coinFlows(ofDay).filter((f) => f.outUsd + f.inUsd > 0);
  if (!flows.length) return null;
  const parts = [`🐋 <b>WHALE DAILY RECAP · ${dayLabel(day)}</b>`];
  const m = meterLine(flows);
  if (m) parts.push("", m);
  parts.push(RULE);
  for (const f of flows.slice(0, maxCoins)) {
    const a = esc(f.asset);
    const net = f.outAmount - f.inAmount;
    const netUsd = f.outUsd - f.inUsd;
    const head =
      netUsd >= 0
        ? `🟢 <b>${a}</b> · net accumulated <b>${esc(amount(net))} ${a}</b> (${usd(netUsd)})`
        : `🔴 <b>${a}</b> · net sent to exchanges <b>${esc(amount(-net))} ${a}</b> (${usd(-netUsd)})`;
    parts.push("", head, `   ⬆️ Withdrawn ${esc(amount(f.outAmount))} (${usd(f.outUsd)}) · ⬇️ Deposited ${esc(amount(f.inAmount))} (${usd(f.inUsd)})`);
  }
  const stables = moves
    .filter((x) => x.time.slice(0, 10) === day && STABLE.has(x.asset) && (x.kind === "exchangeIn" || x.kind === "exchangeOut"))
    .reduce((s, x) => s + (x.kind === "exchangeIn" ? x.usd : -x.usd), 0);
  parts.push(RULE);
  if (Math.abs(stables) >= 1e6) parts.push(stables > 0 ? `💵 Stablecoins: ${usd(stables)} net into exchanges (buying power)` : `💵 Stablecoins: ${usd(-stables)} net out of exchanges`);
  parts.push("<i>Moves of $1M or more into and out of Binance and OKX.</i>", `<a href="${SITE}/en/whales/">Whale portal</a>`, DISCLAIMER);
  return fit(parts);
}

export interface TokenDay {
  symbol: string;
  slug: string;
  /** What the token does with fees: a burn, a buyback or (HYPE) the Assistance Fund's purchases. */
  label: "burn" | "buyback" | "fund";
  amount: number | null;
  usd: number;
  changePct: number | null;
}

const MEDALS = ["🥇", "🥈", "🥉"];

export function burnsMessage(day: string, rows: TokenDay[]): string | null {
  const active = rows.filter((r) => r.usd > 0).sort((a, b) => b.usd - a.usd);
  if (!active.length) return null;
  const word = { burn: "burned", buyback: "bought back", fund: "bought (Assistance Fund)" };
  const tokens = (r: TokenDay) => (r.amount !== null && r.amount > 0 ? `${esc(amount(r.amount))} ${r.symbol}` : "");
  const change = (r: TokenDay) => (r.changePct !== null && Number.isFinite(r.changePct) ? ` · ${r.changePct >= 0 ? "▲" : "▼"} ${pct(r.changePct)} vs prev. day` : "");
  const link = (r: TokenDay) => `<a href="${SITE}/en/${r.slug}/"><b>${r.symbol}</b></a>`;
  const parts = [`🔥 <b>BURNS &amp; BUYBACKS · ${dayLabel(day)}</b>`, RULE, "🏆 <b>TOP 3</b>"];
  active.slice(0, 3).forEach((r, i) => {
    parts.push("", `${MEDALS[i]} ${link(r)} ${word[r.label]} ${tokens(r)}`.trimEnd(), `      💵 <b>${usd(r.usd)}</b>${change(r)}`);
  });
  const rest = active.slice(3);
  if (rest.length) {
    parts.push(RULE, "📋 <b>THE REST</b>", "");
    for (const r of rest) parts.push(`▫️ ${link(r)} ${word[r.label]}${tokens(r) ? ` ${tokens(r)}` : ""} · ${usd(r.usd)}${change(r)}`);
  }
  const total = active.reduce((s, r) => s + r.usd, 0);
  parts.push(RULE, `💰 Total: <b>${usd(total)}</b> taken off the market or bought back with real revenue.`, "", DISCLAIMER);
  return fit(parts);
}

export interface Mover {
  symbol: string;
  change24hPct: number;
}

export interface FlowNet {
  asset: string;
  /** Into exchanges minus out of exchanges, in dollars (positive: more went in). */
  netUsd: number;
}

export interface MarketInput {
  day: string;
  movers: Mover[];
  flows: FlowNet[];
  hotStocksIn: string[];
  hotStocksOut: string[];
  hotCryptoIn: string[];
  hotCryptoOut: string[];
}

/** A news-style daily summary built only from the site's data (no outside news, no paid AI). */
export function marketMessage(x: MarketInput): string {
  const up = x.movers.filter((m) => m.change24hPct > 0).length;
  const down = x.movers.filter((m) => m.change24hPct < 0).length;
  const sorted = [...x.movers].sort((a, b) => b.change24hPct - a.change24hPct);
  const mood = up > down * 1.5 ? "Green day" : down > up * 1.5 ? "Red day" : "Mixed day";
  const head = `${mood}: of ${x.movers.length} tokens on the Radar, ${up} are up and ${down} are down in 24 hours.`;
  const list = (ms: Mover[]) => ms.map((m) => `${esc(m.symbol)} ${pct(m.change24hPct)}`).join(" · ");
  const parts = [`📰 <b>Market summary · ${dayLabel(x.day)}</b>`, "", head];
  if (sorted.length >= 6) parts.push("", `📈 Top gainers: ${list(sorted.slice(0, 3))}`, `📉 Top losers: ${list(sorted.slice(-3).reverse())}`);
  const flows = x.flows.filter((f) => Math.abs(f.netUsd) >= 1e6 && !STABLE.has(f.asset)).sort((a, b) => Math.abs(b.netUsd) - Math.abs(a.netUsd)).slice(0, 4);
  if (flows.length) {
    parts.push("", "🏦 <b>Exchanges (Binance and OKX)</b>");
    for (const f of flows) parts.push(f.netUsd > 0 ? `• ${esc(f.asset)}: ${usd(f.netUsd)} net in · possible selling pressure` : `• ${esc(f.asset)}: ${usd(-f.netUsd)} net out · possible accumulation`);
    const stables = x.flows.filter((f) => STABLE.has(f.asset)).reduce((s, f) => s + f.netUsd, 0);
    if (Math.abs(stables) >= 1e6) parts.push(`• Stablecoins: ${stables > 0 ? `${usd(stables)} net in (buying power on exchanges)` : `${usd(-stables)} net out`}`);
  }
  const radar: string[] = [];
  if (x.hotCryptoIn.length) radar.push(`• Tokens turning HOT: ${x.hotCryptoIn.map(esc).join(", ")}`);
  if (x.hotCryptoOut.length) radar.push(`• Tokens leaving HOT: ${x.hotCryptoOut.map(esc).join(", ")}`);
  if (x.hotStocksIn.length) radar.push(`• Companies turning HOT: ${x.hotStocksIn.map(esc).join(", ")}`);
  if (x.hotStocksOut.length) radar.push(`• Companies leaving HOT: ${x.hotStocksOut.map(esc).join(", ")}`);
  if (radar.length) parts.push("", "🎯 <b>Radar</b> (all four bases)", ...radar);
  parts.push("", `<a href="${SITE}/en/radar/">Radar</a> · <a href="${SITE}/en/whales/">Whales</a>`, DISCLAIMER);
  return fit(parts);
}

export interface AgentCompany {
  id: string;
  name: string;
  sector: string;
  price: number;
  change24hPct: number | null;
  revenue: number;
  revenueGrowth: number | null;
  netIncome: number;
  netMargin: number;
  netDebt: number;
  netDebtEbitda: number | null;
  dividends: number;
  buybacks: number;
  shareholderYield: number;
  sharesChange1y: number | null;
  pe: number | null;
  valuationScore: number | null;
  sectorPeers: number | null;
}

const NUMBERS = ["1️⃣", "2️⃣", "3️⃣", "4️⃣", "5️⃣"];

/** Why a company is on the list, from the four Radar bases, in plain words. */
export function agentReasons(c: AgentCompany): string[] {
  const why: string[] = [];
  if (c.valuationScore !== null && c.sectorPeers) why.push(`cheaper than ${Math.round(100 - c.valuationScore)}% of its ${c.sectorPeers} ${esc(c.sector)} peers${c.pe !== null ? ` (P/E ${nf(1).format(c.pe)})` : ""}`);
  const back = c.dividends + c.buybacks;
  if (back > 0) why.push(`returned ${usd(back)} to shareholders in 12 months (${nf(1).format(c.shareholderYield * 100)}% yield)`);
  else if (c.sharesChange1y !== null && c.sharesChange1y < 0) why.push(`cut its share count ${nf(1).format(-c.sharesChange1y * 100)}% in a year`);
  why.push(`profitable with ${c.netDebt <= 0 ? "no net debt" : "manageable debt"}`);
  return why;
}

export function agentMessage(companies: AgentCompany[]): string | null {
  if (!companies.length) return null;
  const parts = [`🤖 <b>DEFIBLAZE AGENT</b>`, `👀 <b>Worth watching closely</b> · ${companies.length} compan${companies.length === 1 ? "y" : "ies"} today`, RULE];
  companies.forEach((c, i) => {
    const debt = c.netDebt <= 0 ? `none (net cash ${usd(-c.netDebt)})` : `${usd(c.netDebt)} net${c.netDebtEbitda !== null ? ` · ${nf(1).format(c.netDebtEbitda)}× EBITDA` : ""}`;
    const change = c.change24hPct !== null ? ` · ${pct(c.change24hPct)} 24h` : "";
    parts.push(
      "",
      `${NUMBERS[i]} <b>${esc(c.name)}</b> (${esc(c.id)})`,
      `💲 Price: <b>${price(c.price)}</b>${change}`,
      `🏦 Debt: ${debt}`,
      `📈 Revenue: ${usd(c.revenue)}${c.revenueGrowth !== null ? ` · ${pct(c.revenueGrowth * 100)} YoY` : ""}`,
      `💰 Profitability: ${nf(1).format(c.netMargin * 100)}% net margin (${usd(c.netIncome)} profit)`,
      `✅ Why: ${agentReasons(c).join(", ")}.`,
    );
  });
  parts.push(RULE, "<i>Last 12 months from SEC filings.</i>", `<a href="${SITE}/en/radar/">Full list on the Radar</a>`, DISCLAIMER);
  return fit(parts);
}

/** Picks companies not shown for the longest time (never shown first), then the cheapest vs their sector. */
export function pickAgentCompanies<T extends { id: string; valuationScore: number | null }>(hot: T[], shown: Record<string, string>, n = 3): T[] {
  return [...hot]
    .sort((a, b) => (shown[a.id] ?? "").localeCompare(shown[b.id] ?? "") || (a.valuationScore ?? 100) - (b.valuationScore ?? 100) || a.id.localeCompare(b.id))
    .slice(0, n);
}

const NEWS_ICON: Record<string, string> = {
  "Business and economy": "💼",
  "International relations": "🌐",
  "Politics and elections": "🏛️",
  "Armed conflicts and attacks": "⚔️",
  "Disasters and accidents": "🚨",
  "Science and technology": "🔬",
  "Health and environment": "🩺",
  "Law and crime": "⚖️",
};

export function newsMessage(day: string, items: NewsItem[], pageUrl: string): string | null {
  if (!items.length) return null;
  const parts = [`🌍 <b>GLOBAL NEWS · ${dayLabel(day)}</b>`, RULE];
  for (const n of items) {
    const src = n.sourceUrl ? ` <a href="${esc(n.sourceUrl)}">${esc(n.sourceName ?? "Source")}</a>` : "";
    parts.push("", `${NEWS_ICON[n.category] ?? "📰"} <b>${esc(n.category)}</b>`, `${esc(n.text)}${src}`);
  }
  parts.push(RULE, `<i>From <a href="${esc(pageUrl)}">Wikipedia Current events</a> (CC BY-SA 4.0).</i>`);
  return fit(parts);
}

export interface StockReport {
  id: string;
  name: string;
  periodEnd: string;
  revenue: number | null;
  revenueGrowth: number | null;
  netIncome: number | null;
  netMargin: number | null;
  freeCashFlow: number | null;
  buybacks: number | null;
  dividends: number | null;
  pe: number | null;
}

/** Report of a HOT company (all four bases) whose SEC filing brought a new period. */
export function stockReportMessage(s: StockReport): string {
  const lines = [`📊 <b>New report: ${esc(s.name)} (${esc(s.id)})</b>`, `Meets all four Radar bases · last 12 months to ${dayLabel(s.periodEnd)} (SEC)`, ""];
  if (s.revenue !== null) lines.push(`• Revenue: <b>${usd(s.revenue)}</b>${s.revenueGrowth !== null ? ` (${pct(s.revenueGrowth * 100)} YoY)` : ""}`);
  if (s.netIncome !== null) lines.push(`• Net income: ${usd(s.netIncome)}${s.netMargin !== null ? ` · margin ${pct(s.netMargin * 100).replace("+", "")}` : ""}`);
  if (s.freeCashFlow !== null) lines.push(`• Free cash flow: ${usd(s.freeCashFlow)}`);
  const back = (s.buybacks ?? 0) + (s.dividends ?? 0);
  if (back > 0) lines.push(`• Returned to shareholders: ${usd(back)} (buybacks ${usd(s.buybacks ?? 0)}, dividends ${usd(s.dividends ?? 0)})`);
  if (s.pe !== null) lines.push(`• P/E: ${nf(1).format(s.pe)}`);
  lines.push("", `<a href="${SITE}/en/radar/">See it on the Radar</a>`, DISCLAIMER);
  return fit(lines);
}

export interface WeeklyInput {
  hotCrypto: { symbol: string; name: string }[];
  hotStocksNew: string[];
  hotStocksCount: number;
  weekly: Weekly;
}

export function weeklyMessage(x: WeeklyInput): string {
  const parts = [`⭐ <b>Highlights of the week</b>`];
  parts.push("", "🎯 <b>HOT tokens</b> (all four bases)");
  parts.push(x.hotCrypto.length ? x.hotCrypto.map((t) => `• ${esc(t.symbol)} · ${esc(t.name)}`).join("\n") : "• None meets all four this week.");
  parts.push("", `🏢 <b>HOT companies:</b> ${x.hotStocksCount}${x.hotStocksNew.length ? ` · new this week: ${x.hotStocksNew.map(esc).join(", ")}` : ""}`);
  const w = x.weekly;
  parts.push("", "🐋 <b>What whales accumulated (7 days)</b>");
  if (w.coins.length) {
    for (const c of w.coins.slice(0, 6)) parts.push(`• <b>${esc(c.asset)}</b>: ${esc(amount(c.amount))} (${usd(c.usd)}) in ${wallets(c.wallets)}`);
  } else parts.push("• No accumulation of $1M or more this week.");
  if (Math.abs(w.stablesUsd) >= 1e6) parts.push(`• Stablecoins: ${w.stablesUsd > 0 ? `gathered ${usd(w.stablesUsd)}` : `spent ${usd(-w.stablesUsd)}`}`);
  if (w.wallets.length) {
    parts.push("", "<b>Wallets that accumulated the most</b>");
    for (const wl of w.wallets.slice(0, 5)) {
      const e = EXPLORERS[wl.chain];
      const coins = wl.assets.slice(0, 3).map((a) => a.asset).join(", ");
      parts.push(`• <a href="${e.address}${wl.address}">${esc(shortAddr(wl.address))}</a> (${e.name}): ${usd(wl.usd)} in ${esc(coins)}`);
    }
  }
  parts.push("", `<a href="${SITE}/en/whales/#weekly">Full table and CSV</a> · <a href="${SITE}/en/radar/">Radar</a>`, DISCLAIMER);
  return fit(parts);
}

function dayLabel(iso: string): string {
  const d = new Date(`${iso.slice(0, 10)}T12:00:00Z`);
  return new Intl.DateTimeFormat("en-US", { day: "numeric", month: "short", timeZone: "UTC" }).format(d);
}

/** Joins lines and keeps the message under Telegram's limit (cuts whole lines). */
function fit(lines: string[]): string {
  let text = lines.join("\n");
  if (text.length <= MAX_CHARS) return text;
  const out: string[] = [];
  for (const l of text.split("\n")) {
    if (out.join("\n").length + l.length + 40 > MAX_CHARS) break;
    out.push(l);
  }
  text = `${out.join("\n")}\n…\n${DISCLAIMER}`;
  return text;
}

/** Sends one HTML message; retries when Telegram asks to wait (429). The token never appears in errors. */
export async function sendMessage(token: string, chatId: string, text: string): Promise<void> {
  for (let attempt = 0; attempt < 4; attempt++) {
    const res = await fetch(`https://api.telegram.org/bot${token}/sendMessage`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ chat_id: chatId, text, parse_mode: "HTML", link_preview_options: { is_disabled: true } }),
      signal: AbortSignal.timeout(30_000),
    });
    const body = (await res.json().catch(() => ({}))) as { ok?: boolean; description?: string; parameters?: { retry_after?: number } };
    if (res.ok && body.ok) return;
    if (res.status === 429 && body.parameters?.retry_after) {
      await new Promise((r) => setTimeout(r, (body.parameters!.retry_after! + 1) * 1000));
      continue;
    }
    throw new Error(`Telegram sendMessage: HTTP ${res.status} ${(body.description ?? "").split(token).join("***").slice(0, 200)}`);
  }
  throw new Error("Telegram sendMessage: still rate limited");
}
