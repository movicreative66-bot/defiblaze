import { ArrowRight, CalendarClock, Flame, HandCoins, TrendingDown, TrendingUp } from "lucide-react";
import type { Metadata } from "next";
import { hasLocale } from "next-intl";
import { getTranslations } from "next-intl/server";
import { notFound } from "next/navigation";
import { Footer } from "@/components/layout/Footer";
import { Header } from "@/components/layout/Header";
import { HomeRadar } from "@/components/opportunities/HomeRadar";
import { HomeWhales } from "@/components/whales/HomeWhales";
import { Countdown } from "@/components/today/Countdown";
import { EmberFloat, type Ember } from "@/components/today/EmberFloat";
import { Reveal } from "@/components/today/Reveal";
import { CountUp } from "@/components/ui/CountUp";
import { TokenBadge } from "@/components/ui/TokenBadge";
import { routing, type AppLocale } from "@/i18n/routing";
import { formatCompact, formatDay, formatPct, formatUsdCompact } from "@/lib/format";
import { localePath } from "@/lib/site";
import { pageMetadata } from "@/lib/seo";
import { HomeJsonLd } from "@/components/seo/JsonLd";
import { buildToday, type TodayCoin } from "@/lib/today";
import { loadStockOpportunities } from "@/lib/data";
import { stockSlugs } from "@/lib/radar-pages";
import { Spark } from "@/components/ui/Spark";

export async function generateMetadata({ params }: PageProps<"/[locale]">): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: "today" });
  return pageMetadata({ locale: locale as AppLocale, title: t("metaTitle"), description: t("metaDescription") });
}


export default async function TodayPage({ params }: PageProps<"/[locale]">) {
  const { locale: l } = await params;
  if (!hasLocale(routing.locales, l)) notFound();
  const locale = l as AppLocale;
  const t = await getTranslations("today");
  const data = buildToday();
  const usd = (v: number) => formatUsdCompact(v, locale);
  const day = (d: string) => formatDay(d, locale, "medium");
  const signed = (v: number) => `${v > 0 ? "+" : v < 0 ? "−" : ""}${formatPct(Math.abs(v), locale, 2)}`;

  // "Burned the most today" is a burn of the day: CAKE's weekly net average does not compete.
  const top = data.coins.find((c) => !c.gross);
  const leader = data.ranking.rows[0];
  const inflating = [...data.ranking.rows].reverse().find((r) => r.changePct > 0);
  const buildDay = data.asOf.slice(0, 10);
  const daysTo = (d: string) => Math.round((Date.parse(`${d}T00:00:00Z`) - Date.parse(`${buildDay}T00:00:00Z`)) / 86_400_000);
  const rankMax = Math.max(...data.ranking.rows.map((r) => Math.abs(r.changePct)), 0.01);

  // Hero embers: the tracked tokens (burns and buybacks) and the companies on the Radar that buy
  // back their shares (HOT first, then a base away), taken in turns.
  const tokenEmbers: Ember[] = data.coins
    .filter((c) => c.logo)
    .map((c) => ({ key: `t-${c.id}`, href: localePath(locale, c.id), logo: c.logo as string, symbol: c.symbol, kind: "token" }));
  const sSlug = stockSlugs();
  const rank = { hot: 0, near: 1 } as Record<string, number>;
  const companyEmbers: Ember[] = (loadStockOpportunities()?.data.items ?? [])
    .filter((i) => i.logo && sSlug.has(i.id) && (i.status === "hot" || i.status === "near"))
    .sort((a, b) => rank[a.status] - rank[b.status] || (a.valuationScore ?? 100) - (b.valuationScore ?? 100))
    .slice(0, 6)
    .map((i) => ({ key: `c-${i.id}`, href: localePath(locale, "radar", "stock", sSlug.get(i.id) as string), logo: i.logo as string, symbol: i.id, kind: "company" }));
  const embers: Ember[] = [];
  for (let k = 0; k < Math.max(tokenEmbers.length, companyEmbers.length); k++) {
    if (tokenEmbers[k]) embers.push(tokenEmbers[k]);
    if (k % 2 === 1 && companyEmbers[(k - 1) / 2]) embers.push(companyEmbers[(k - 1) / 2]);
  }
  for (const c of companyEmbers) if (!embers.includes(c)) embers.push(c);

  const coinLine = (c: TodayCoin) => {
    if (c.gross) return c.amount > 0 ? t("coin.netAvg") : t("coin.netUp");
    if (c.kind === "buyback") return t("coin.bought");
    if (c.amount < 1 && c.lastBurn) return t("coin.lastBurn", { date: day(c.lastBurn.date) });
    return t("coin.burnedOn", { date: day(c.date) });
  };

  return (
    <>
      <HomeJsonLd locale={locale} />
      <Header />
      <main className="mx-auto max-w-[1240px] space-y-6 px-4 py-8 sm:px-6 sm:py-10">
        {/* ---------- Hero ---------- */}
        <section className="today-hero panel relative px-5 py-8 sm:px-10 sm:py-12" aria-labelledby="today-title">
          <span className="today-glow today-glow-a" aria-hidden="true" />
          <span className="today-glow today-glow-b" aria-hidden="true" />
          <div className="grid gap-x-10 gap-y-7 lg:grid-cols-[minmax(0,1fr)_400px]">
            {/* Headline */}
            <div>
              <div className="fade-up">
                <p className="inline-flex items-center gap-2 rounded-full border border-border bg-bg/40 px-3 py-1 text-[12px] font-medium text-muted backdrop-blur">
                  <span className="live-dot size-2 rounded-full bg-emerald-400" aria-hidden="true" />
                  {t("live", { date: formatDay(buildDay, locale, "long") })}
                </p>
              </div>
              <div className="fade-up" style={{ ["--d" as string]: "80ms" }}>
                <h1 id="today-title" className="mt-5 text-[34px] font-semibold leading-[1.05] tracking-tight sm:text-[56px]">
                  <span className="text-blaze-shine">{t("title")}</span>
                </h1>
              </div>
              <div className="fade-up" style={{ ["--d" as string]: "160ms" }}>
                <p className="mt-4 max-w-[600px] text-[15px] leading-relaxed text-muted">{t("intro", { count: data.coins.length })}</p>
              </div>
            </div>

            {/* Embers: tokens and companies rising out of the fire (under the headline on phones). */}
            <div className="fade-up lg:col-start-2 lg:row-span-2 lg:row-start-1" style={{ ["--d" as string]: "200ms" }}>
              <EmberFloat embers={embers} label={t("ember.label")} legend={{ tokens: t("ember.tokens"), companies: t("ember.companies") }} />
            </div>

            {/* Totals and podium */}
            <div className="fade-up lg:self-end" style={{ ["--d" as string]: "240ms" }}>
              <div className="flex flex-wrap items-end gap-x-10 gap-y-4">
                <div>
                  <p className="text-[12px] font-medium uppercase tracking-[0.14em] text-muted">{t("total24")}</p>
                  <p className="mt-1 text-[44px] font-semibold leading-none tracking-tight tabular-nums text-text sm:text-[60px]">
                    <CountUp value={data.totalUsd} format={{ kind: "usdCompact" }} durationMs={1400} />
                  </p>
                </div>
                <div className="pb-1">
                  <p className="text-[12px] font-medium uppercase tracking-[0.14em] text-muted">{t("total7")}</p>
                  <p className="mt-1 text-[26px] font-semibold leading-none tabular-nums text-text">
                    <CountUp value={data.totalWeekUsd} format={{ kind: "usdCompact" }} durationMs={1400} />
                  </p>
                </div>
              </div>
              <p className="mt-3 text-[12px] text-muted/80">{t("totalNote")}</p>

              {/* Podium: the three biggest burners of the day. */}
              <p className="mt-7 text-[11px] font-semibold uppercase tracking-[0.14em] text-muted">{t("podium")}</p>
              <ol className="mt-2.5 grid gap-2.5 sm:grid-cols-3" aria-label={t("podium")}>
                {data.coins.slice(0, 3).map((c, i) => (
                  <li key={c.id}>
                    <a href={localePath(locale, c.id)} className="lift flex h-full items-center gap-3 rounded-2xl border border-border bg-bg/45 p-3 backdrop-blur sm:flex-col sm:items-start sm:gap-2">
                      <span className="flex items-center gap-2">
                        <span className={`grid size-6 shrink-0 place-items-center rounded-full text-[11px] font-bold ${i === 0 ? "text-bg" : "bg-surface-2 text-muted"}`} style={i === 0 ? { background: "var(--blaze-gradient)" } : undefined}>
                          {i + 1}
                        </span>
                        <TokenBadge symbol={c.symbol} color={c.color} logo={c.logo} size={28} />
                        <span className="text-[14px] font-semibold text-text sm:hidden">{c.symbol}</span>
                      </span>
                      <span className="min-w-0 flex-1 text-right sm:w-full sm:text-left">
                        <span className="block text-[16px] font-semibold tabular-nums text-text">{usd(Math.max(c.usd, 0))}</span>
                        <span className="block truncate text-[11px] text-muted">
                          <span className="hidden font-semibold text-text sm:inline">{c.symbol} · </span>
                          {c.kind === "buyback" ? t("coin.boughtShort") : c.gross ? t("coin.netShort") : t("coin.burnedShort")}
                        </span>
                      </span>
                    </a>
                  </li>
                ))}
              </ol>
            </div>
          </div>
        </section>

        {/* ---------- Radar: today's HOT tokens and stocks (smaller box in the hero's style) ---------- */}
        <HomeRadar />

        {/* ---------- Whales: the last 24 hours of large moves ---------- */}
        <HomeWhales />

        {/* ---------- Highlights ---------- */}
        <section aria-label={t("highlights")} className="grid gap-4 md:grid-cols-3">
          {[
            top && {
              key: "top",
              icon: Flame,
              label: t("hl.top"),
              id: top.id,
              symbol: top.symbol,
              color: top.color,
              logo: top.logo,
              value: usd(top.usd),
              line: t("hl.topLine", { amount: formatCompact(top.amount, locale), symbol: top.symbol, date: day(top.date) }),
            },
            leader && {
              key: "leader",
              icon: TrendingDown,
              label: t("hl.leader", { year: data.ranking.year }),
              id: leader.id,
              symbol: leader.symbol,
              color: leader.color,
              logo: leader.logo,
              value: `${leader.estimated ? "≈ " : ""}${signed(leader.changePct)}`,
              line: t("hl.leaderLine"),
            },
            inflating && {
              key: "infl",
              icon: TrendingUp,
              label: t("hl.inflating", { year: data.ranking.year }),
              id: inflating.id,
              symbol: inflating.symbol,
              color: inflating.color,
              logo: inflating.logo,
              value: `${inflating.estimated ? "≈ " : ""}${signed(inflating.changePct)}`,
              line: t("hl.inflatingLine"),
            },
          ]
            .filter((h): h is NonNullable<typeof h> => Boolean(h))
            .map((h, i) => (
              <div key={h.key} className="fade-up" style={{ ["--d" as string]: `${380 + i * 90}ms` }}>
                <a href={localePath(locale, h.id)} className="lift panel block h-full p-5">
                  <p className="flex items-center gap-2 text-[12px] font-medium uppercase tracking-[0.12em] text-muted">
                    <h.icon className="size-4 text-blaze-3" aria-hidden="true" />
                    {h.label}
                  </p>
                  <div className="mt-4 flex items-center gap-3">
                    <TokenBadge symbol={h.symbol} color={h.color} logo={h.logo} size={40} />
                    <div>
                      <p className="text-[28px] font-semibold leading-none tracking-tight tabular-nums text-text">{h.value}</p>
                      <p className="mt-1 text-[13px] font-medium text-text">{h.symbol}</p>
                    </div>
                  </div>
                  <p className="mt-3 text-[12px] leading-relaxed text-muted">{h.line}</p>
                </a>
              </div>
            ))}
        </section>

        <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_360px]">
          {/* ---------- Every coin today ---------- */}
          <section aria-labelledby="coins-title">
            <Reveal>
              <div className="mb-3 flex items-end justify-between gap-3">
                <h2 id="coins-title" className="text-[13px] font-semibold uppercase tracking-[0.14em] text-muted">
                  {t("coinsTitle")}
                </h2>
                <p className="text-[12px] text-muted/80">{t("coinsNote")}</p>
              </div>
            </Reveal>
            <div className="grid gap-3 sm:grid-cols-2">
              {data.coins.map((c, i) => {
                const shown = c.amount < 1 && c.lastBurn ? c.lastBurn : { amount: Math.max(c.amount, 0), usd: Math.max(c.usd, 0) };
                return (
                  <Reveal key={c.id} delay={(i % 2) * 80 + Math.floor(i / 2) * 60}>
                    <a href={localePath(locale, c.id)} className="lift panel flex h-full flex-col p-4">
                      <div className="flex items-center gap-3">
                        <TokenBadge symbol={c.symbol} color={c.color} logo={c.logo} size={34} />
                        <div className="min-w-0 flex-1">
                          <p className="text-[15px] font-semibold text-text">{c.symbol}</p>
                          <p className="truncate text-[11px] text-muted">{c.name}</p>
                        </div>
                        <span className="inline-flex items-center gap-1 rounded-full bg-surface-2 px-2 py-0.5 text-[11px] text-muted">
                          {c.kind === "buyback" ? <HandCoins className="size-3" aria-hidden="true" /> : <Flame className="size-3" aria-hidden="true" />}
                          {c.kind === "buyback" ? t("coin.buybackTag") : c.batched ? t("coin.weeklyTag") : t("coin.burnTag")}
                        </span>
                      </div>
                      <div className="mt-4 flex items-end justify-between gap-3">
                        <div>
                          <p className="text-[22px] font-semibold leading-none tabular-nums text-text">{usd(shown.usd)}</p>
                          <p className="mt-1 text-[12px] tabular-nums text-muted">
                            {formatCompact(shown.amount, locale)} {c.symbol}
                          </p>
                        </div>
                        {c.changePct !== null && c.amount >= 1 ? (
                          <span className={`rounded-md px-1.5 py-0.5 text-[12px] font-medium tabular-nums ${c.changePct >= 0 ? "bg-emerald-400/10 text-emerald-300" : "bg-rose-400/10 text-rose-300"}`}>
                            {c.changePct >= 0 ? "▲" : "▼"} {formatPct(Math.abs(c.changePct), locale, 0)}
                          </span>
                        ) : null}
                      </div>
                      <div className="mt-3">
                        <Spark values={c.spark} color={c.color} delay={i * 60} />
                      </div>
                      <div className="mt-2 flex justify-between gap-3 text-[11px] text-muted">
                        <span>{coinLine(c)}</span>
                        <span className="tabular-nums">{c.gross ? t("coin.gross", { value: usd(c.gross.usd) }) : t("coin.week", { value: usd(c.week) })}</span>
                      </div>
                    </a>
                  </Reveal>
                );
              })}
            </div>
          </section>

          {/* ---------- Upcoming events ---------- */}
          <aside aria-labelledby="events-title" className="lg:sticky lg:top-36 lg:self-start">
            <Reveal>
              <section className="panel p-5">
                <h2 id="events-title" className="flex items-center gap-2 text-[15px] font-semibold text-text">
                  <CalendarClock className="size-4 text-blaze-3" aria-hidden="true" />
                  {t("events.title")}
                </h2>
                <p className="mt-0.5 text-[12px] text-muted">{t("events.subtitle")}</p>
                <ol className="relative mt-5 space-y-5 before:absolute before:inset-y-1 before:left-[17px] before:w-px before:bg-border">
                  {data.events.map((e, i) => {
                    const d = daysTo(e.date);
                    const soon = d <= 1;
                    return (
                      <Reveal as="li" key={e.id} delay={i * 90} className="relative flex gap-3">
                        <span className="relative z-10 shrink-0">
                          {e.symbol && e.color ? (
                            <TokenBadge symbol={e.symbol} color={e.color} logo={e.logo} size={36} />
                          ) : (
                            <span className="grid size-9 place-items-center rounded-full text-[13px] font-bold text-bg" style={{ background: "var(--blaze-gradient)" }}>
                              {String(e.values.year ?? "").slice(2)}
                            </span>
                          )}
                          {soon ? <span className="live-dot absolute -right-0.5 -top-0.5 size-2.5 rounded-full bg-blaze-3 ring-2 ring-surface" aria-hidden="true" /> : null}
                        </span>
                        <div className="min-w-0 flex-1">
                          <div className="flex flex-wrap items-baseline justify-between gap-x-2">
                            <p className="text-[14px] font-semibold text-text">{t(`events.${e.kind}.title`, e.values)}</p>
                            <p className={`text-[12px] font-medium ${soon ? "text-blaze-3" : "text-muted"}`}>
                              <Countdown date={e.date} buildDays={d} />
                            </p>
                          </div>
                          <p className="mt-0.5 text-[12px] text-muted">
                            {e.estimated ? t("events.estimatedOn", { date: day(e.date) }) : day(e.date)}
                          </p>
                          <p className="mt-1.5 text-[12px] leading-relaxed text-muted">
                            {t(`events.${e.kind}.body`, {
                              ...e.values,
                              amount: typeof e.values.amount === "number" ? formatCompact(e.values.amount, locale) : "",
                            })}
                          </p>
                        </div>
                      </Reveal>
                    );
                  })}
                </ol>
                <p className="mt-5 border-t border-border pt-3 text-[11px] leading-relaxed text-muted/80">{t("events.note")}</p>
              </section>
            </Reveal>
          </aside>
        </div>

        {/* ---------- Year ranking (top 5) ---------- */}
        <Reveal>
          <section className="panel panel-blaze p-5 sm:p-6" aria-labelledby="year-title">
            <div className="flex flex-wrap items-end justify-between gap-3">
              <div>
                <h2 id="year-title" className="text-[15px] font-semibold text-text">
                  {t("ranking.title", { year: data.ranking.year })}
                </h2>
                <p className="mt-0.5 text-[13px] text-muted">{t("ranking.subtitle")}</p>
              </div>
              <a href={localePath(locale, "compare")} className="inline-flex items-center gap-1 text-[13px] font-medium text-blaze-2 hover:text-text">
                {t("ranking.cta")}
                <ArrowRight className="size-4" aria-hidden="true" />
              </a>
            </div>
            <ol className="mt-5 space-y-3">
              {data.ranking.rows.slice(0, 5).map((r, i) => (
                <li key={r.id}>
                  <a href={localePath(locale, r.id)} className="grid grid-cols-[22px_minmax(0,1fr)_auto] items-center gap-x-3 gap-y-2 rounded-lg px-1 py-1.5 hover:bg-surface-2 sm:grid-cols-[22px_150px_minmax(0,1fr)_100px] sm:gap-y-0 sm:py-1">
                    <span className="text-[13px] font-semibold tabular-nums text-muted">{i + 1}</span>
                    <span className="flex items-center gap-2">
                      <TokenBadge symbol={r.symbol} color={r.color} logo={r.logo} size={24} />
                      <span className="text-[14px] font-semibold text-text">{r.symbol}</span>
                    </span>
                    <span className="order-last col-span-3 col-start-1 h-2.5 rounded-full bg-surface-2 sm:order-none sm:col-span-1 sm:col-start-auto">
                      <span
                        className="grow-x block h-2.5 rounded-full"
                        style={{
                          width: `${Math.max((Math.abs(r.changePct) / rankMax) * 100, 2)}%`,
                          background: r.changePct < 0 ? "var(--blaze-gradient)" : "var(--chart-contrast)",
                          ["--d" as string]: `${200 + i * 90}ms`,
                        }}
                      />
                    </span>
                    <span className="text-right text-[14px] font-semibold tabular-nums text-text">
                      {r.estimated ? "≈ " : ""}
                      {signed(r.changePct)}
                    </span>
                  </a>
                </li>
              ))}
            </ol>
          </section>
        </Reveal>
      </main>
      <Footer showMethodology={false} />
    </>
  );
}
