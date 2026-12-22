import type { AppLocale } from "@/i18n/routing";
import { formatCompact, formatPct, formatUsd, formatUsdCompact } from "@/lib/format";
import type { SyrupState } from "@/lib/schemas";
import type { MonthlyBuybackConfig } from "@/tokens/types";
import { Panel } from "../ui/Panel";

type L = Record<AppLocale, string>;
const T = {
  title: { es: "Recompras mensuales vs emisión", en: "Monthly buybacks vs issuance" },
  subtitle: {
    es: "Maple informa sus ingresos y recompras por mes. Cada mes recompra SYRUP con una parte de los ingresos; cada pocos meses se emite SYRUP nuevo.",
    en: "Maple reports its revenue and buybacks by month. Each month it buys back SYRUP with part of its revenue; every few months new SYRUP is minted.",
  },
  revenueMonth: { es: "Ingresos de {month}", en: "{month} revenue" },
  revenueLine: { es: "{pct} va a recompras: {usd}", en: "{pct} goes to buybacks: {usd}" },
  revenueRule: { es: "Según la regla MIP-021 de Maple", en: "Per Maple's MIP-021 rule" },
  lastMonth: { es: "Recompra de {month}", en: "{month} buyback" },
  year: { es: "Recomprado en {year}", en: "Bought back in {year}" },
  y12: { es: "Últimos 12 meses", en: "Last 12 months" },
  avg: { es: "Precio promedio {price}", en: "Average price {price}" },
  months: { es: "{n} meses con recompra", en: "{n} months with a buyback" },
  boughtVsMinted: { es: "Recomprado {b} · emitido {m}", en: "Bought back {b} · minted {m}" },
  more: { es: "Más oferta: se emitió más de lo que se recompró", en: "More supply: more was minted than bought back" },
  less: { es: "Menos oferta: se recompró más de lo que se emitió", en: "Less supply: more was bought back than minted" },
  colMonth: { es: "Mes", en: "Month" },
  colRevenue: { es: "Ingresos (MIP-021)", en: "Revenue (MIP-021)" },
  colUsd: { es: "Recompra", en: "Buyback" },
  colTokens: { es: "SYRUP recomprado", en: "SYRUP bought" },
  colAvg: { es: "Precio prom.", en: "Avg price" },
  colMinted: { es: "SYRUP emitido", en: "SYRUP minted" },
  none: { es: "Sin recompra", en: "No buyback" },
  note: {
    es: "Recompras: tabla oficial de Maple (maple.finance/transparency/syrup), leída automáticamente. Ingresos: desde julio de 2026 la regla MIP-021 fija qué parte de los ingresos del mes va a recompras (10% por debajo de US$1,5M, 20% hasta US$2M, 30% por encima), así que ingresos = recompra ÷ esa parte; coincide con los ingresos que Maple informó para julio (US$1,37M) y agosto (US$1,47M). Antes de julio de 2026 no había una regla fija. Emitido: SYRUP nuevo creado en la red, leído en Ethereum. Lo recomprado queda en el Syrup Strategic Fund: no se quema.",
    en: "Buybacks: Maple's official table (maple.finance/transparency/syrup), read automatically. Revenue: since July 2026 the MIP-021 rule sets the share of the month's revenue that goes to buybacks (10% below US$1.5M, 20% up to US$2M, 30% above), so revenue = buyback ÷ that share; it matches the revenue Maple reported for July (US$1.37M) and August (US$1.47M). Before July 2026 there was no fixed rule. Minted: new SYRUP created on-chain, read on Ethereum. What is bought back stays in the Syrup Strategic Fund: it is not burned.",
  },
  source: { es: "Ver la tabla oficial", en: "See the official table" },
} satisfies Record<string, L>;

const fill = (s: string, vars: Record<string, string | number>) => Object.entries(vars).reduce((a, [k, v]) => a.replace(`{${k}}`, String(v)), s);

function monthLabel(month: string, locale: AppLocale, style: "long" | "short" = "short") {
  const d = new Date(`${month}-01T00:00:00Z`);
  const s = d.toLocaleDateString(locale === "es" ? "es-AR" : "en-US", { month: style, year: "numeric", timeZone: "UTC" });
  return s.charAt(0).toUpperCase() + s.slice(1);
}

/** The month's revenue implied by the tier rule (buyback ÷ share, in the tier where it falls). */
export function revenueFromTiers(usd: number, tiers: MonthlyBuybackConfig["tiers"]): { revenue: number; share: number } | null {
  let lower = 0;
  for (const tier of tiers) {
    const revenue = usd / tier.share;
    if (revenue >= lower && (tier.upTo == null || revenue < tier.upTo)) return { revenue, share: tier.share };
    lower = tier.upTo ?? Infinity;
  }
  return null;
}

export function MonthlyBuybacks({ state, config, symbol, locale }: { state: SyrupState; config: MonthlyBuybackConfig; symbol: string; locale: AppLocale }) {
  const l = (k: keyof typeof T) => T[k][locale];
  const rows = state.buybacks;
  if (rows.length === 0) return null;
  const last = rows[0];
  const mintedByMonth = new Map<string, number>();
  for (const [d, v] of Object.entries(state.minted)) mintedByMonth.set(d.slice(0, 7), (mintedByMonth.get(d.slice(0, 7)) ?? 0) + v);
  const bought = new Map(rows.map((r) => [r.month, r]));

  // Every month from the first buyback to the latest buyback or mint, newest first (gaps = no buyback).
  const months: string[] = [];
  const newest = [last.month, ...mintedByMonth.keys()].sort().at(-1)!;
  for (let m = newest; m >= rows.at(-1)!.month; ) {
    months.push(m);
    const d = new Date(`${m}-01T00:00:00Z`);
    d.setUTCMonth(d.getUTCMonth() - 1);
    m = d.toISOString().slice(0, 7);
  }
  const twelve = months.slice(0, 12);
  const b12 = twelve.reduce((s, m) => s + (bought.get(m)?.tokens ?? 0), 0);
  const m12 = twelve.reduce((s, m) => s + (mintedByMonth.get(m) ?? 0), 0);
  const year = last.month.slice(0, 4);
  const yearRows = rows.filter((r) => r.month.startsWith(year));
  const yearUsd = yearRows.reduce((s, r) => s + r.usd, 0);
  const yearTokens = yearRows.reduce((s, r) => s + r.tokens, 0);
  const lastRev = last.month >= config.tiersFrom ? revenueFromTiers(last.usd, config.tiers) : null;
  const tk = (v: number) => `${formatCompact(v, locale)} ${symbol}`;
  const max = Math.max(b12, m12, 1);

  return (
    <Panel id="burn-history" title={l("title")} subtitle={l("subtitle")}>
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        {lastRev ? (
          <div className="rounded-2xl border border-[var(--color-border-strong)] bg-surface-2/80 p-4 sm:p-5">
            <p className="text-[12px] font-medium uppercase tracking-[0.12em] text-muted">{fill(l("revenueMonth"), { month: monthLabel(last.month, locale, "long") })}</p>
            <p className="text-blaze mt-2 text-[26px] font-semibold leading-tight tracking-tight tabular-nums">{formatUsd(lastRev.revenue, locale, 0)}</p>
            <p className="mt-1 text-[13px] tabular-nums text-muted">
              {fill(l("revenueLine"), { pct: formatPct(lastRev.share * 100, locale, 0), usd: formatUsd(last.usd, locale, 0) })}
            </p>
            <p className="mt-1.5 text-[12px] text-muted">{l("revenueRule")}</p>
          </div>
        ) : null}
        <div className="rounded-2xl border border-border bg-surface-2/60 p-4 sm:p-5">
          <p className="text-[12px] font-medium uppercase tracking-[0.12em] text-muted">{fill(l("lastMonth"), { month: monthLabel(last.month, locale, "long") })}</p>
          <p className="mt-2 text-[26px] font-semibold leading-tight tracking-tight tabular-nums text-text">{tk(last.tokens)}</p>
          <p className="mt-1 text-[13px] tabular-nums text-muted">{formatUsd(last.usd, locale, 0)} · {fill(l("avg"), { price: formatUsd(last.avgPrice, locale, 4) })}</p>
        </div>
        <div className="rounded-2xl border border-border bg-surface-2/60 p-4 sm:p-5">
          <p className="text-[12px] font-medium uppercase tracking-[0.12em] text-muted">{fill(l("year"), { year })}</p>
          <p className="mt-2 text-[26px] font-semibold leading-tight tracking-tight tabular-nums text-text">{tk(yearTokens)}</p>
          <p className="mt-1 text-[13px] tabular-nums text-muted">{formatUsd(yearUsd, locale, 0)}</p>
          <p className="mt-1.5 text-[12px] text-muted">{fill(l("months"), { n: yearRows.length })}</p>
        </div>
        <div className="rounded-2xl border border-border bg-surface-2/60 p-4 sm:p-5">
          <p className="text-[12px] font-medium uppercase tracking-[0.12em] text-muted">{l("y12")}</p>
          <p className="mt-2 text-[26px] font-semibold leading-tight tracking-tight tabular-nums text-text">
            {m12 > b12 ? "+" : "−"}
            {tk(Math.abs(m12 - b12))}
          </p>
          <p className="mt-1 text-[13px] tabular-nums text-muted">{fill(l("boughtVsMinted"), { b: formatCompact(b12, locale), m: formatCompact(m12, locale) })}</p>
          <p className="mt-1.5 text-[12px] text-muted">{m12 > b12 ? l("more") : l("less")}</p>
        </div>
      </div>

      <div className="mt-5 space-y-3 rounded-2xl border border-border bg-surface-2/40 p-4 text-[12px] sm:p-5">
        {[
          { label: l("colTokens"), value: b12, bg: "var(--chart-contrast)" },
          { label: l("colMinted"), value: m12, bg: "var(--blaze-gradient)" },
        ].map((r) => (
          <div key={r.label} className="grid items-center gap-x-3 gap-y-1 sm:grid-cols-[170px_minmax(0,1fr)_120px]">
            <span className="text-muted">{r.label} · {l("y12").toLowerCase()}</span>
            <span className="h-3 rounded-full bg-surface-2">
              <span className="block h-3 rounded-full" style={{ width: `${(r.value / max) * 100}%`, background: r.bg }} />
            </span>
            <span className="tabular-nums text-text sm:text-right">{tk(r.value)}</span>
          </div>
        ))}
      </div>

      <div className="mt-5 overflow-x-auto rounded-2xl border border-border">
        <table className="w-full min-w-[640px] text-left text-[13px]">
          <thead className="whitespace-nowrap bg-surface-2/60 text-[11px] uppercase tracking-[0.1em] text-muted">
            <tr>
              {(["colMonth", "colRevenue", "colUsd", "colTokens", "colAvg", "colMinted"] as const).map((k, i) => (
                <th key={k} scope="col" className={`px-3 py-2.5 font-medium ${i > 0 ? "text-right" : ""}`}>
                  {l(k)}
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="whitespace-nowrap tabular-nums">
            {months.map((m) => {
              const r = bought.get(m);
              const rev = r && m >= config.tiersFrom ? revenueFromTiers(r.usd, config.tiers) : null;
              const minted = mintedByMonth.get(m);
              return (
                <tr key={m} className="border-t border-border">
                  <th scope="row" className="px-3 py-2 font-medium text-text">{monthLabel(m, locale)}</th>
                  <td className="px-3 py-2 text-right text-muted">
                    {rev ? `${formatUsdCompact(rev.revenue, locale)} (${formatPct(rev.share * 100, locale, 0)})` : "—"}
                  </td>
                  <td className="px-3 py-2 text-right text-text">{r ? formatUsd(r.usd, locale, 0) : <span className="text-muted">{l("none")}</span>}</td>
                  <td className="px-3 py-2 text-right text-text">{r ? formatCompact(r.tokens, locale) : "—"}</td>
                  <td className="px-3 py-2 text-right text-muted">{r ? formatUsd(r.avgPrice, locale, 4) : "—"}</td>
                  <td className="px-3 py-2 text-right text-text">{minted ? `+${formatCompact(minted, locale)}` : "—"}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      <p className="mt-4 text-[12px] leading-relaxed text-muted">
        {l("note")}{" "}
        <a href={config.buybacksUrl} target="_blank" rel="noopener noreferrer" className="underline underline-offset-2 hover:text-text">
          {l("source")}
        </a>
      </p>
    </Panel>
  );
}
