/**
 * Telegram helpers for the Premium channel (phase P1): sending messages with the Bot API and building the texts from
 * the site's data. Builders are pure (data in, text out) so they can be tested and printed without sending anything.
 * Bot API: https://core.telegram.org/bots/api#sendmessage (HTML parse mode, 4,096 characters a message).
 */
import type { Move, WhaleChain } from "../../src/lib/whales";
import type { Weekly } from "../../src/lib/whales-weekly";

export const SITE = "https://defiblaze.online";
export const DISCLAIMER = "<i>Datos públicos, no es consejo financiero.</i>";
const MAX_CHARS = 4_000;

export function esc(s: string): string {
  return s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}

const nf = (digits: number) => new Intl.NumberFormat("es-AR", { maximumFractionDigits: digits, minimumFractionDigits: 0 });

/** US$1,23 M · US$950 K · US$12 */
export function usd(v: number): string {
  const a = Math.abs(v);
  const sign = v < 0 ? "−" : "";
  if (a >= 1e9) return `${sign}US$${nf(2).format(a / 1e9)} mil M`;
  if (a >= 1e6) return `${sign}US$${nf(a >= 1e8 ? 0 : 1).format(a / 1e6)} M`;
  if (a >= 1e3) return `${sign}US$${nf(0).format(a / 1e3)} K`;
  return `${sign}US$${nf(a < 10 ? 2 : 0).format(a)}`;
}

export function amount(v: number): string {
  return nf(Math.abs(v) >= 100 ? 0 : Math.abs(v) >= 1 ? 2 : 4).format(v);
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

function moveLine(m: Move): string {
  const e = EXPLORERS[m.chain];
  const what = `<b>${esc(amount(m.amount))} ${esc(m.asset)}</b> (${usd(m.usd)})`;
  let how: string;
  if (m.kind === "exchangeIn") how = `🔴 entra a ${esc(m.toExchange ?? "")} · posible venta`;
  else if (m.kind === "exchangeOut") how = `🟢 sale de ${esc(m.fromExchange ?? "")} · posible acumulación`;
  else if (m.kind === "exchangeToExchange") how = `🔁 de ${esc(m.fromExchange ?? "")} a ${esc(m.toExchange ?? "")}`;
  else how = `🐋 entre wallets: <a href="${e.address}${m.from}">${esc(shortAddr(m.from))}</a> → <a href="${e.address}${m.to}">${esc(shortAddr(m.to))}</a>`;
  return `${what} en ${e.name}\n${how} · <a href="${e.tx}${m.tx}">ver</a>`;
}

/** One message with the new alert moves, biggest first; null when there are none. */
export function whaleAlertsMessage(moves: Move[], maxLines = 12): string | null {
  if (!moves.length) return null;
  const sorted = [...moves].sort((a, b) => b.usd - a.usd);
  const shown = sorted.slice(0, maxLines);
  const lines = shown.map(moveLine);
  const more = sorted.length - shown.length;
  return fit([`🐋 <b>Movimientos de ballenas</b>`, "", lines.join("\n\n"), more > 0 ? `\n…y ${more} más en la web.` : "", "", `<a href="${SITE}/es/whales/">Ver todo en DefiBlaze</a>`, DISCLAIMER]);
}

export interface TokenDay {
  symbol: string;
  slug: string;
  /** What the token does with fees: a burn, a buyback or (HYPE) the Assistance Fund's purchases. */
  label: "quema" | "recompra" | "fondo";
  amount: number | null;
  usd: number;
  changePct: number | null;
}

export function burnsMessage(day: string, rows: TokenDay[]): string | null {
  const active = rows.filter((r) => r.usd > 0).sort((a, b) => b.usd - a.usd);
  if (!active.length) return null;
  const word = { quema: "quemó", recompra: "recompró", fondo: "compró (Assistance Fund)" };
  const lines = active.map((r) => {
    const tokens = r.amount !== null && r.amount > 0 ? `${esc(amount(r.amount))} ${r.symbol} ` : "";
    const change = r.changePct !== null && Number.isFinite(r.changePct) ? ` · ${pct(r.changePct)} vs día anterior` : "";
    return `• <a href="${SITE}/es/${r.slug}/"><b>${r.symbol}</b></a> ${word[r.label]} ${tokens}(${usd(r.usd)})${change}`;
  });
  const total = active.reduce((s, r) => s + r.usd, 0);
  return fit([`🔥 <b>Quemas y recompras del ${dayLabel(day)}</b>`, "", ...lines, "", `Total: <b>${usd(total)}</b> sacados del mercado o recomprados con ingresos reales.`, "", DISCLAIMER]);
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
  const mood = up > down * 1.5 ? "Día verde" : down > up * 1.5 ? "Día rojo" : "Día mixto";
  const head = `${mood}: de ${x.movers.length} tokens que sigue el Radar, ${up} suben y ${down} bajan en 24 horas.`;
  const list = (ms: Mover[]) => ms.map((m) => `${esc(m.symbol)} ${pct(m.change24hPct)}`).join(" · ");
  const parts = [`📰 <b>Resumen del mercado · ${dayLabel(x.day)}</b>`, "", head];
  if (sorted.length >= 6) parts.push("", `📈 Más suben: ${list(sorted.slice(0, 3))}`, `📉 Más bajan: ${list(sorted.slice(-3).reverse())}`);
  const flows = x.flows.filter((f) => Math.abs(f.netUsd) >= 1e6 && !STABLE.has(f.asset)).sort((a, b) => Math.abs(b.netUsd) - Math.abs(a.netUsd)).slice(0, 4);
  if (flows.length) {
    parts.push("", "🏦 <b>Exchanges (Binance y OKX)</b>");
    for (const f of flows) parts.push(f.netUsd > 0 ? `• ${esc(f.asset)}: entraron neto ${usd(f.netUsd)} · posible presión de venta` : `• ${esc(f.asset)}: salieron neto ${usd(-f.netUsd)} · posible acumulación`);
    const stables = x.flows.filter((f) => STABLE.has(f.asset)).reduce((s, f) => s + f.netUsd, 0);
    if (Math.abs(stables) >= 1e6) parts.push(`• Stablecoins: ${stables > 0 ? `entraron neto ${usd(stables)} (poder de compra en exchanges)` : `salieron neto ${usd(-stables)}`}`);
  }
  const radar: string[] = [];
  if (x.hotCryptoIn.length) radar.push(`• Tokens que pasan a HOT: ${x.hotCryptoIn.map(esc).join(", ")}`);
  if (x.hotCryptoOut.length) radar.push(`• Tokens que dejan HOT: ${x.hotCryptoOut.map(esc).join(", ")}`);
  if (x.hotStocksIn.length) radar.push(`• Empresas que pasan a HOT: ${x.hotStocksIn.map(esc).join(", ")}`);
  if (x.hotStocksOut.length) radar.push(`• Empresas que dejan HOT: ${x.hotStocksOut.map(esc).join(", ")}`);
  if (radar.length) parts.push("", "🎯 <b>Radar</b> (las 4 bases)", ...radar);
  parts.push("", `<a href="${SITE}/es/radar/">Radar</a> · <a href="${SITE}/es/whales/">Ballenas</a>`, DISCLAIMER);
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
  const lines = [`📊 <b>Nuevo reporte: ${esc(s.name)} (${esc(s.id)})</b>`, `Cumple las 4 bases del Radar · últimos 12 meses hasta el ${dayLabel(s.periodEnd)} (SEC)`, ""];
  if (s.revenue !== null) lines.push(`• Ingresos: <b>${usd(s.revenue)}</b>${s.revenueGrowth !== null ? ` (${pct(s.revenueGrowth * 100)} interanual)` : ""}`);
  if (s.netIncome !== null) lines.push(`• Ganancia neta: ${usd(s.netIncome)}${s.netMargin !== null ? ` · margen ${pct(s.netMargin * 100).replace("+", "")}` : ""}`);
  if (s.freeCashFlow !== null) lines.push(`• Flujo de caja libre: ${usd(s.freeCashFlow)}`);
  const back = (s.buybacks ?? 0) + (s.dividends ?? 0);
  if (back > 0) lines.push(`• Devuelto a los accionistas: ${usd(back)} (recompras ${usd(s.buybacks ?? 0)}, dividendos ${usd(s.dividends ?? 0)})`);
  if (s.pe !== null) lines.push(`• P/E: ${nf(1).format(s.pe)}`);
  lines.push("", `<a href="${SITE}/es/radar/">Ver en el Radar</a>`, DISCLAIMER);
  return fit(lines);
}

export interface WeeklyInput {
  hotCrypto: { symbol: string; name: string }[];
  hotStocksNew: string[];
  hotStocksCount: number;
  weekly: Weekly;
}

export function weeklyMessage(x: WeeklyInput): string {
  const parts = [`⭐ <b>Lo destacado de la semana</b>`];
  parts.push("", "🎯 <b>Tokens HOT</b> (cumplen las 4 bases)");
  parts.push(x.hotCrypto.length ? x.hotCrypto.map((t) => `• ${esc(t.symbol)} · ${esc(t.name)}`).join("\n") : "• Esta semana ninguno cumple las cuatro.");
  parts.push("", `🏢 <b>Empresas HOT:</b> ${x.hotStocksCount}${x.hotStocksNew.length ? ` · nuevas esta semana: ${x.hotStocksNew.map(esc).join(", ")}` : ""}`);
  const w = x.weekly;
  parts.push("", "🐋 <b>Qué acumularon las ballenas (7 días)</b>");
  if (w.coins.length) {
    for (const c of w.coins.slice(0, 6)) parts.push(`• <b>${esc(c.asset)}</b>: ${esc(amount(c.amount))} (${usd(c.usd)}) en ${c.wallets} wallet${c.wallets === 1 ? "" : "s"}`);
  } else parts.push("• Sin acumulaciones de US$1M o más esta semana.");
  if (Math.abs(w.stablesUsd) >= 1e6) parts.push(`• Stablecoins: ${w.stablesUsd > 0 ? `juntaron ${usd(w.stablesUsd)}` : `gastaron ${usd(-w.stablesUsd)}`}`);
  if (w.wallets.length) {
    parts.push("", "<b>Wallets que más acumularon</b>");
    for (const wl of w.wallets.slice(0, 5)) {
      const e = EXPLORERS[wl.chain];
      const coins = wl.assets.slice(0, 3).map((a) => a.asset).join(", ");
      parts.push(`• <a href="${e.address}${wl.address}">${esc(shortAddr(wl.address))}</a> (${e.name}): ${usd(wl.usd)} en ${esc(coins)}`);
    }
  }
  parts.push("", `<a href="${SITE}/es/whales/#weekly">Cuadro completo y CSV</a> · <a href="${SITE}/es/radar/">Radar</a>`, DISCLAIMER);
  return fit(parts);
}

function dayLabel(iso: string): string {
  const d = new Date(`${iso.slice(0, 10)}T12:00:00Z`);
  return new Intl.DateTimeFormat("es-AR", { day: "numeric", month: "short", timeZone: "UTC" }).format(d);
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
