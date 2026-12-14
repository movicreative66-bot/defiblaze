import { ArrowDownRight, ArrowUpRight, Building2, CalendarDays, Flame, ShieldAlert, Sparkles } from "lucide-react";
import { getLocale, getTranslations } from "next-intl/server";
import type { AppLocale } from "@/i18n/routing";
import { loadStockOpportunities } from "@/lib/data";
import { formatDateTimeUtc, formatPct, formatUsdCompact } from "@/lib/format";
import { STOCK_BASES, STOCK_RULES, hotWithin, movesWithin, type StockItem } from "@/lib/opportunities";
import { localePath } from "@/lib/site";
import { stockSlugs } from "@/lib/radar-pages";
import { StockCard } from "./StockCard";
import { StockTable } from "./StockTable";

/** Stocks half of the opportunities page (teal), same structure as the crypto half. */
export async function StocksSection({ data }: { data: ReturnType<typeof loadStockOpportunities> }) {
  const t = await getTranslations("opportunities");
  const locale = (await getLocale()) as AppLocale;
  const items = data?.data.items ?? [];
  const history = data?.history ?? [];
  const byId = new Map(items.map((i) => [i.id, i]));
  const of = (status: StockItem["status"]) =>
    items.filter((i) => i.status === status).sort((a, b) => (a.valuationScore ?? 100) - (b.valuationScore ?? 100));
  const hot = of("hot");
  const near = of("near");
  const listed = [...hot, ...near];
  const discarded = items.length - listed.length;
  const week = hotWithin(history, 7);
  const month = hotWithin(history, 30);
  const moves = movesWithin(history, 7, "listed");
  const days = history.length;
  const pct = (v: number) => formatPct(v * 100, locale, 0);
  const name = (id: string) => byId.get(id)?.id ?? id;

  const ruleText: Record<(typeof STOCK_BASES)[number], string> = {
    profit: t("stockBases.profit.rule"),
    shareholder: t("stockBases.shareholder.rule", { min: pct(STOCK_RULES.minShareholderYield), cut: pct(STOCK_RULES.minShareReduction) }),
    debt: t("stockBases.debt.rule", { max: STOCK_RULES.maxNetDebtEbitda }),
    cheap: t("stockBases.cheap.rule", { max: STOCK_RULES.maxCheapPe, peers: STOCK_RULES.minSectorPeers }),
  };

  return (
    <section id="stocks" className="mt-12 scroll-mt-28 space-y-10" aria-labelledby="stocks-title">
      <div className="rounded-[1.125rem] border border-teal-400/25 bg-teal-400/[0.04] p-5 sm:p-6">
        <h2 id="stocks-title" className="flex items-center gap-2 text-2xl font-semibold text-teal-50">
          <Building2 className="size-6 text-teal-300" aria-hidden="true" />
          {t("stocksTitle")}
        </h2>
        <p className="mt-2 max-w-[780px] text-[14px] leading-relaxed text-teal-50/80">{t("stocks.lead")}</p>
        {data ? <p className="mt-2 text-[12px] text-muted">{t("updated", { date: formatDateTimeUtc(data.data.updatedAt, locale) })}</p> : null}

        <h3 className="mt-5 text-[13px] font-semibold uppercase tracking-[0.14em] text-muted">{t("basesTitle")}</h3>
        <ol className="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {STOCK_BASES.map((b, n) => (
            <li key={b} className="rounded-xl border border-teal-400/15 bg-teal-400/[0.05] p-3.5">
              <p className="flex items-center gap-2 text-[14px] font-semibold text-teal-50">
                <span className="inline-flex size-5 items-center justify-center rounded-md bg-teal-400/25 text-[11px]">{n + 1}</span>
                {t(`stockBases.${b}.title`)}
              </p>
              <p className="mt-1.5 text-[12.5px] leading-relaxed text-teal-50/70">{ruleText[b]}</p>
            </li>
          ))}
        </ol>
        <dl className="mt-5 grid grid-cols-2 gap-3 border-t border-teal-400/15 pt-4 sm:grid-cols-4">
          {[
            { k: "counts.hot", v: hot.length, cls: "text-orange-200" },
            { k: "counts.near", v: near.length, cls: "text-amber-200" },
            { k: "counts.discarded", v: discarded, cls: "text-muted" },
            { k: "stocks.universe", v: items.length, cls: "text-text" },
          ].map((s) => (
            <div key={s.k}>
              <dt className="text-[12px] text-muted">{t(s.k)}</dt>
              <dd className={`mt-0.5 text-2xl font-semibold tabular-nums ${s.cls}`}>{s.v}</dd>
            </div>
          ))}
        </dl>
      </div>

      {/* ---------- HOT today ---------- */}
      <section aria-labelledby="stocks-hot-title">
        <h3 id="stocks-hot-title" className="flex items-center gap-2 text-xl font-semibold">
          <Flame className="size-5 text-orange-300" aria-hidden="true" />
          {t("hotTitle")}
        </h3>
        <p className="mt-1 text-[13px] text-muted">{t("stocks.hotNote")}</p>
        {hot.length ? (
          <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {hot.map((i, n) => (
              <StockCard key={i.id} item={i} index={n} />
            ))}
          </div>
        ) : (
          <p className="panel mt-4 p-5 text-[14px] text-muted">{t("stocks.hotEmpty")}</p>
        )}
      </section>

      {/* ---------- Week / month / moves ---------- */}
      <section className="grid gap-3 lg:grid-cols-3" aria-label={t("historyLabel")}>
        {[
          { title: t("weekTitle"), list: week, span: 7 },
          { title: t("monthTitle"), list: month, span: 30 },
        ].map((block) => (
          <div key={block.span} className="rounded-[1.125rem] border border-teal-400/15 bg-teal-400/[0.03] p-5">
            <h4 className="flex items-center gap-2 text-[15px] font-semibold">
              <CalendarDays className="size-4 text-teal-300" aria-hidden="true" />
              {block.title}
            </h4>
            {block.list.length ? (
              <ul className="mt-3 grid grid-cols-2 gap-x-4 gap-y-1.5">
                {block.list.slice(0, 12).map((s) => (
                  <li key={s.id} className="flex items-center justify-between text-[13px]">
                    <span className="font-semibold text-text">{name(s.id)}</span>
                    <span className="tabular-nums text-muted">{t("daysHot", { days: s.days, of: Math.min(block.span, days) })}</span>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="mt-3 text-[13px] text-muted">{t("noneYet")}</p>
            )}
          </div>
        ))}
        <div className="rounded-[1.125rem] border border-teal-400/15 bg-teal-400/[0.03] p-5">
          <h4 className="flex items-center gap-2 text-[15px] font-semibold">
            <Sparkles className="size-4 text-teal-300" aria-hidden="true" />
            {t("movesTitle")}
          </h4>
          {days < 2 ? (
            <p className="mt-3 text-[13px] text-muted">{t("movesFilling")}</p>
          ) : (
            <div className="mt-3 space-y-2 text-[13px]">
              <p className="flex flex-wrap items-center gap-1.5">
                <ArrowUpRight className="size-4 text-emerald-300" aria-hidden="true" />
                <span className="text-muted">{t("entered")}</span>
                {moves.entered.length ? moves.entered.map((id) => <span key={id} className="rounded-md bg-emerald-400/10 px-1.5 py-0.5 font-semibold text-emerald-200">{name(id)}</span>) : <span className="text-muted">—</span>}
              </p>
              <p className="flex flex-wrap items-center gap-1.5">
                <ArrowDownRight className="size-4 text-rose-300" aria-hidden="true" />
                <span className="text-muted">{t("left")}</span>
                {moves.left.length ? moves.left.map((id) => <span key={id} className="rounded-md bg-rose-400/10 px-1.5 py-0.5 font-semibold text-rose-200">{name(id)}</span>) : <span className="text-muted">—</span>}
              </p>
            </div>
          )}
        </div>
      </section>

      {/* ---------- Near ---------- */}
      <section aria-labelledby="stocks-near-title">
        <h3 id="stocks-near-title" className="text-xl font-semibold">
          {t("nearTitle")} <span className="text-muted">· {near.length}</span>
        </h3>
        <p className="mt-1 text-[13px] text-muted">{t("nearNote")}</p>
        {near.length ? (
          <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {near.map((i, n) => (
              <StockCard key={i.id} item={i} index={n} />
            ))}
          </div>
        ) : (
          <p className="panel mt-4 p-5 text-[14px] text-muted">{t("nearEmpty")}</p>
        )}
      </section>

      {/* ---------- Table ---------- */}
      <section className="rounded-[1.125rem] border border-teal-400/15 bg-teal-400/[0.02] p-2 sm:p-3" aria-labelledby="stocks-table-title">
        <h3 id="stocks-table-title" className="px-3 pt-3 text-[15px] font-semibold">
          {t("tableTitle")}
        </h3>
        <p className="px-3 pb-2 pt-1 text-[12.5px] text-muted">{t("stocks.tableNote", { discarded, total: items.length })}</p>
        <StockTable items={listed} hrefs={Object.fromEntries(listed.map((i) => [i.id, localePath(locale, "radar", "stock", stockSlugs().get(i.id) ?? "")]))} />
      </section>

      {/* ---------- Excluded ---------- */}
      {data?.data.excluded.length ? (
        <details className="panel p-5">
          <summary className="flex cursor-pointer items-center gap-2 text-[14px] font-semibold">
            <ShieldAlert className="size-4 text-amber-300" aria-hidden="true" />
            {t("stocks.excludedTitle", { count: data.data.excluded.length })}
          </summary>
          <p className="mt-2 text-[12.5px] text-muted">{t("stocks.excludedNote", { mcap: formatUsdCompact(STOCK_RULES.minMarketCap, locale) })}</p>
          <ul className="mt-3 flex flex-wrap gap-2 text-[12.5px]">
            {data.data.excluded.map((e) => (
              <li key={e.id} className="rounded-lg bg-surface-2 px-2.5 py-1" title={e.name}>
                <span className="font-semibold text-text">{e.id}</span>{" "}
                <span className="text-muted">· {e.reasons.map((r) => t(`stocks.excludedReason.${r}`)).join(", ")}</span>
              </li>
            ))}
          </ul>
        </details>
      ) : null}
    </section>
  );
}
