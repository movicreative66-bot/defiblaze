import { ArrowLeft, Building2, CalendarClock, Check, ChevronRight, Coins, Flame, Info, X } from "lucide-react";
import { getTranslations } from "next-intl/server";
import { Spark } from "@/components/ui/Spark";
import { TokenBadge } from "@/components/ui/TokenBadge";
import { Link } from "@/i18n/navigation";
import type { Status } from "@/lib/opportunities";
import { STATUS_STYLE } from "./statusStyle";

/** Everything an asset page shows, already translated and formatted (crypto and stocks alike). */
export interface AssetView {
  market: "crypto" | "stocks";
  symbol: string;
  name: string;
  sector: string;
  logo: string | null;
  color: string;
  price: string;
  priceNote: string | null;
  change24hPct: number | null;
  change24hText: string | null;
  spark: number[];
  status: Status;
  statusLabel: string;
  valuation: { label: string; cls: string } | null;
  lead: string;
  updated: string;
  out: { title: string; note: string } | null;
  bases: { title: string; on: boolean; detail: string }[];
  notes: string[];
  metrics: { label: string; value: string }[];
  peers: {
    note: string;
    columns: string[];
    rows: { label: string; href: string | null; current: boolean; status: Status; statusLabel: string; values: string[] }[];
  };
  history: { stats: { label: string; value: string }[]; note: string | null };
  siteLink: { href: string; label: string } | null;
  disclaimer: string;
}

/** Layout of one radar asset page (token or stock). */
export async function RadarAssetView({ view, h1 }: { view: AssetView; h1: string }) {
  const t = await getTranslations("opportunities.asset");
  const stock = view.market === "stocks";
  const accent = stock ? "text-teal-300" : "text-[var(--accent-violet)]";
  const ring = stock ? "ring-teal-400/40 bg-teal-400/15" : "ring-[var(--accent-violet)]/40 bg-[var(--accent-violet)]/20";
  const up = (view.change24hPct ?? 0) >= 0;

  return (
    <main className="mx-auto max-w-[1040px] px-4 py-8 sm:px-6 sm:py-10">
      <nav aria-label="breadcrumb" className="flex flex-wrap items-center gap-1 text-[12.5px] text-muted">
        <Link href="/radar" className="hover:text-text">
          {t("breadcrumb")}
        </Link>
        <ChevronRight className="size-3.5" aria-hidden="true" />
        <Link href={stock ? "/radar#stocks" : "/radar#crypto"} className="hover:text-text">
          {stock ? t("stock") : t("crypto")}
        </Link>
        <ChevronRight className="size-3.5" aria-hidden="true" />
        <span className="text-text">{view.symbol}</span>
      </nav>

      {/* ---------- Header ---------- */}
      <section
        className={`panel relative mt-4 overflow-hidden p-5 sm:p-7 ${stock ? "border-teal-400/25" : "panel-blaze"}`}
        aria-labelledby="asset-title"
      >
        <div className="flex items-center gap-3">
          <TokenBadge symbol={view.symbol} color={view.color} logo={view.logo ?? undefined} size={44} />
          <p className="flex min-w-0 flex-1 items-center gap-1.5 text-[12px] font-medium uppercase tracking-[0.14em] text-muted">
            {stock ? <Building2 className={`size-3.5 shrink-0 ${accent}`} aria-hidden="true" /> : <Coins className={`size-3.5 shrink-0 ${accent}`} aria-hidden="true" />}
            <span className="truncate">
              {view.name} · {view.sector}
            </span>
          </p>
          <span className={`inline-flex shrink-0 items-center gap-1 rounded-full px-3 py-1 text-[13px] font-semibold ${STATUS_STYLE[view.status]}`}>
            {view.status === "hot" ? <Flame className="size-3.5" aria-hidden="true" /> : null}
            {view.statusLabel}
          </span>
        </div>
        <h1 id="asset-title" className="mt-4 text-[26px] font-semibold leading-tight tracking-tight sm:text-[34px]">
          {h1}
        </h1>
        <p className="mt-2 max-w-[640px] text-[15px] leading-relaxed text-[var(--body-strong)]">{view.lead}</p>

        <div className="mt-5 grid gap-4 sm:grid-cols-[auto_1fr] sm:items-end">
          <div>
            <p className="text-[30px] font-semibold leading-none tabular-nums text-text">{view.price}</p>
            <div className="mt-2 flex flex-wrap items-center gap-2">
              {view.change24hText ? (
                <span className={`rounded-md px-1.5 py-0.5 text-[12.5px] font-medium tabular-nums ${up ? "bg-emerald-400/10 text-emerald-300" : "bg-rose-400/10 text-rose-300"}`}>
                  {view.change24hText}
                </span>
              ) : null}
              {view.valuation ? <span className={`rounded-md px-2 py-0.5 text-[12px] font-semibold ${view.valuation.cls}`}>{view.valuation.label}</span> : null}
            </div>
            {view.priceNote ? <p className="mt-1.5 text-[11px] text-muted/80">{view.priceNote}</p> : null}
          </div>
          {view.spark.length > 1 ? (
            <div className="sm:max-w-[420px] sm:justify-self-end sm:w-full">
              <Spark values={view.spark} color={up ? "#34d399" : "#fb7185"} delay={0} scale="range" height={56} />
            </div>
          ) : null}
        </div>
        <p className="mt-3 text-[12px] text-muted">{view.updated}</p>
      </section>

      {view.out ? (
        <div className="mt-4 flex gap-3 rounded-xl border border-amber-300/30 bg-amber-300/[0.06] p-4 text-[13.5px]">
          <CalendarClock className="mt-0.5 size-4 shrink-0 text-amber-200" aria-hidden="true" />
          <div>
            <p className="font-semibold text-amber-100">{view.out.title}</p>
            <p className="mt-1 text-muted">{view.out.note}</p>
          </div>
        </div>
      ) : null}

      {/* ---------- Bases ---------- */}
      <section className="mt-8" aria-labelledby="bases-title">
        <h2 id="bases-title" className="text-xl font-semibold">
          {t("basesTitle")}
        </h2>
        <ul className="mt-4 grid gap-3 sm:grid-cols-2">
          {view.bases.map((b) => (
            <li key={b.title} className={`rounded-xl p-4 ring-1 ${b.on ? ring : "bg-surface/60 ring-border"}`}>
              <p className="flex items-center gap-2 text-[15px] font-semibold text-text">
                {b.on ? <Check className={`size-4 ${accent}`} aria-hidden="true" /> : <X className="size-4 text-rose-300" aria-hidden="true" />}
                {b.title}
                <span className={`ml-auto text-[11.5px] font-medium ${b.on ? "text-emerald-300" : "text-rose-300"}`}>{b.on ? t("met") : t("notMet")}</span>
              </p>
              <p className="mt-1.5 text-[13px] leading-relaxed text-muted">{b.detail}</p>
            </li>
          ))}
        </ul>
        {view.notes.map((n) => (
          <p key={n} className="mt-3 flex gap-2 text-[13px] text-muted">
            <Check className="mt-0.5 size-3.5 shrink-0 text-emerald-300" aria-hidden="true" />
            {n}
          </p>
        ))}
      </section>

      {/* ---------- Key numbers ---------- */}
      <section className="mt-8" aria-labelledby="metrics-title">
        <h2 id="metrics-title" className="text-xl font-semibold">
          {t("metricsTitle")}
        </h2>
        <dl className="panel mt-4 grid grid-cols-2 gap-x-4 gap-y-4 p-5 sm:grid-cols-3 lg:grid-cols-4">
          {view.metrics.map((m) => (
            <div key={m.label}>
              <dt className="text-[12px] text-muted">{m.label}</dt>
              <dd className="mt-0.5 text-[16px] font-semibold tabular-nums text-text">{m.value}</dd>
            </div>
          ))}
        </dl>
      </section>

      {/* ---------- Peers ---------- */}
      <section className="mt-8" aria-labelledby="peers-title">
        <h2 id="peers-title" className="text-xl font-semibold">
          {t("peersTitle")}
        </h2>
        <p className="mt-1 text-[13px] text-muted">{view.peers.note}</p>
        <div className="panel mt-4 overflow-x-auto">
          <table className="w-full min-w-[560px] text-[13px]">
            <thead>
              <tr className="border-b border-border text-left text-[11.5px] uppercase tracking-wide text-muted">
                {view.peers.columns.map((c, i) => (
                  <th key={c} scope="col" className={`px-3 py-2.5 font-medium ${i >= 2 ? "text-right" : ""}`}>
                    {c}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {view.peers.rows.map((r) => (
                <tr key={r.label} className={`border-b border-border/60 last:border-0 ${r.current ? (stock ? "bg-teal-400/[0.07]" : "bg-[var(--accent-violet)]/10") : ""}`}>
                  <th scope="row" className="px-3 py-2.5 text-left font-semibold text-text">
                    {r.href && !r.current ? (
                      <Link href={r.href} className="hover:underline">
                        {r.label}
                      </Link>
                    ) : (
                      r.label
                    )}
                  </th>
                  <td className="px-3 py-2.5">
                    <span className={`inline-flex items-center rounded-full px-2 py-0.5 text-[11px] font-semibold ${STATUS_STYLE[r.status]}`}>{r.statusLabel}</span>
                  </td>
                  {r.values.map((v, i) => (
                    <td key={i} className="px-3 py-2.5 text-right tabular-nums">
                      {v}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {/* ---------- History ---------- */}
      <section className="mt-8" aria-labelledby="history-title">
        <h2 id="history-title" className="text-xl font-semibold">
          {t("historyTitle")}
        </h2>
        <dl className="panel mt-4 grid grid-cols-2 gap-4 p-5 sm:grid-cols-4">
          {view.history.stats.map((s) => (
            <div key={s.label}>
              <dt className="text-[12px] text-muted">{s.label}</dt>
              <dd className="mt-0.5 text-[18px] font-semibold tabular-nums text-text">{s.value}</dd>
            </div>
          ))}
        </dl>
        {view.history.note ? <p className="mt-2 text-[12.5px] text-muted">{view.history.note}</p> : null}
      </section>

      {/* ---------- Links + disclaimer ---------- */}
      <div className="mt-8 flex flex-wrap gap-2">
        <Link href={stock ? "/radar#stocks" : "/radar#crypto"} className="inline-flex items-center gap-1.5 rounded-lg border border-border bg-surface/60 px-3 py-2 text-[13px] font-medium text-text hover:bg-surface-2">
          <ArrowLeft className="size-4" aria-hidden="true" />
          {t("backLink")}
        </Link>
        {view.siteLink ? (
          <Link href={view.siteLink.href} className="inline-flex items-center gap-1.5 rounded-lg border border-border bg-surface/60 px-3 py-2 text-[13px] font-medium text-text hover:bg-surface-2">
            <Flame className="size-4 text-orange-300" aria-hidden="true" />
            {view.siteLink.label}
          </Link>
        ) : null}
        <Link href="/radar#method" className="inline-flex items-center gap-1.5 rounded-lg border border-border bg-surface/60 px-3 py-2 text-[13px] font-medium text-text hover:bg-surface-2">
          <Info className="size-4" aria-hidden="true" />
          {t("methodLink")}
        </Link>
      </div>
      <p className="mt-6 text-[12px] leading-relaxed text-muted">{view.disclaimer}</p>
    </main>
  );
}
