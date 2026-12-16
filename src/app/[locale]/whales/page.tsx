import { ArrowDownLeft, ArrowDown, ArrowUpRight, Building2, Fish, Info, Repeat, TrendingDown, TrendingUp, Wallet as WalletIcon, Waves, type LucideIcon } from "lucide-react";
import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import type { ReactNode } from "react";
import { Footer } from "@/components/layout/Footer";
import { Header } from "@/components/layout/Header";
import { Reveal } from "@/components/today/Reveal";
import { CountUp } from "@/components/ui/CountUp";
import { AssetIcon } from "@/components/whales/AssetIcon";
import { OceanScene, type OceanWhale } from "@/components/whales/OceanScene";
import { WeeklyAccumulation } from "@/components/whales/WeeklyAccumulation";
import { WhaleFeed, type FeedRow } from "@/components/whales/WhaleFeed";
import { CHAIN_META, CHAIN_ORDER, TIER_STYLE, shortAddress } from "@/components/whales/whaleUi";
import type { AppLocale } from "@/i18n/routing";
import { formatDateTimeUtc, formatNumber, formatUsdCompact } from "@/lib/format";
import { localePath } from "@/lib/site";
import { PageJsonLd } from "@/components/seo/JsonLd";
import { datasetLd, pageMetadata } from "@/lib/seo";
import { MIN_MOVE_USD, TIERS, type Move, type WhaleChain } from "@/lib/whales";
import { SIGNAL_MIN_SHARE, SIGNAL_MIN_USD } from "@/lib/whales-accumulation";
import { loadWhales } from "@/lib/whales-data";
import { weeklyAccumulation } from "@/lib/whales-weekly";

const FEED_ROWS = 200;
const DAY = 86400_000;

export async function generateMetadata({ params }: PageProps<"/[locale]/whales">): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: "whales" });
  return pageMetadata({ locale: locale as AppLocale, segments: ["whales"], title: t("metaTitle"), description: t("metaDescription") });
}

/** Amount with sensible precision: whole units for big amounts, a few decimals for BTC-sized ones. */
function amount(v: number, locale: string): string {
  return formatNumber(v, locale, v >= 1000 ? 0 : 2);
}

/** Section heading in the home page's style: small uppercase eyebrow, title, one-line note. */
function SectionHead({ id, icon: Icon, color, eyebrow, title, note }: { id: string; icon: LucideIcon; color: string; eyebrow: string; title: string; note: ReactNode }) {
  return (
    <div className="mb-5">
      <p className="flex items-center gap-2 text-[11px] font-semibold uppercase tracking-[0.16em] text-muted">
        <span className="inline-flex size-6 items-center justify-center rounded-lg border border-border bg-surface-2/70">
          <Icon className={`size-3.5 ${color}`} aria-hidden="true" />
        </span>
        {eyebrow}
      </p>
      <h2 id={id} className="mt-2 text-[24px] font-semibold tracking-tight sm:text-[28px]">
        {title}
      </h2>
      <p className="mt-1 max-w-[760px] text-[13px] leading-relaxed text-muted">{note}</p>
    </div>
  );
}

function ChainDot({ chain }: { chain: WhaleChain }) {
  return <span className="inline-block size-2 shrink-0 rounded-full" style={{ background: CHAIN_META[chain].color, boxShadow: `0 0 8px ${CHAIN_META[chain].color}` }} aria-hidden="true" />;
}

/** Whale portal: large moves on Ethereum, BNB Chain, Bitcoin and Solana, wallets, accumulation and exchange flows. */
export default async function WhalesPage({ params }: PageProps<"/[locale]/whales">) {
  const { locale: l } = await params;
  const locale = l as AppLocale;
  const t = await getTranslations("whales");
  const data = loadWhales();
  const ref = data.updatedAt ? Date.parse(data.updatedAt) : 0;
  const usd = (v: number) => formatUsdCompact(v, locale);
  const minLabel = `US$${MIN_MOVE_USD / 1e6}M`;

  // ---------------------------------------------------------------- last 24 hours
  const day = data.moves.filter((m) => Date.parse(m.time) >= ref - DAY);
  const sum = (list: Move[]) => list.reduce((s, m) => s + m.usd, 0);
  const toEx = day.filter((m) => m.toExchange && m.toExchange !== m.fromExchange);
  const fromEx = day.filter((m) => m.fromExchange && m.toExchange !== m.fromExchange);
  const kpis = [
    { k: "moves", v: day.length, spec: { kind: "compact" } as const, icon: Waves, cls: "text-text" },
    { k: "volume", v: sum(day), spec: { kind: "usdCompact" } as const, icon: Fish, cls: "text-text" },
    { k: "toExchanges", v: sum(toEx), spec: { kind: "usdCompact" } as const, icon: ArrowUpRight, cls: "text-rose-200" },
    { k: "fromExchanges", v: sum(fromEx), spec: { kind: "usdCompact" } as const, icon: ArrowDownLeft, cls: "text-emerald-200" },
  ];

  const weekly = weeklyAccumulation(data.moves, ref - 7 * DAY);

  // ---------------------------------------------------------------- ocean: the day's biggest moves as whales
  const biggest = [...(day.length ? day : data.moves)].sort((a, b) => b.usd - a.usd).slice(0, 5);
  const top = biggest[0]?.usd ?? 1;
  const whales: OceanWhale[] = biggest.map((m) => ({
    key: `${m.chain}:${m.id}`,
    href: CHAIN_META[m.chain].tx + m.tx,
    label: `${amount(m.amount, locale)} ${m.asset}`,
    sub: `${usd(m.usd)} · ${CHAIN_META[m.chain].name}`,
    weight: m.usd / top,
    color: CHAIN_META[m.chain].color,
  }));

  // ---------------------------------------------------------------- live feed
  const end = (m: Move, side: "from" | "to") => ({ address: m[side], exchange: side === "from" ? m.fromExchange : m.toExchange, href: CHAIN_META[m.chain].address + m[side] });
  const feed: FeedRow[] = data.moves.slice(0, FEED_ROWS).map((m) => ({
    id: `${m.chain}:${m.id}`,
    chain: m.chain,
    time: m.time,
    timeLabel: formatDateTimeUtc(m.time, locale),
    asset: m.asset,
    amountLabel: amount(m.amount, locale),
    usdLabel: usd(m.usd),
    big: m.usd >= 50_000_000,
    kind: m.kind,
    internal: m.fromExchange !== null && m.fromExchange === m.toExchange,
    from: end(m, "from"),
    to: end(m, "to"),
    txHref: CHAIN_META[m.chain].tx + m.tx,
  }));

  // ---------------------------------------------------------------- wallets
  const tierCount = Object.fromEntries(TIERS.map((x) => [x.id, data.wallets.filter((w) => w.tier === x.id).length]));
  const tiered = data.wallets.filter((w) => w.tier);
  const topWallets = tiered.slice(0, 25);

  // ---------------------------------------------------------------- accumulation
  const acc = data.accumulation?.rows ?? [];
  const withHistory = acc.filter((r) => r.d7.since);
  const accumulating = withHistory.filter((r) => r.d7.signal === "accumulating").sort((a, b) => b.d7.usd - a.d7.usd).slice(0, 8);
  const distributing = withHistory.filter((r) => r.d7.signal === "distributing").sort((a, b) => a.d7.usd - b.d7.usd).slice(0, 8);
  const firstSignal = data.accumulation ? formatDateTimeUtc(new Date(Date.parse(data.accumulation.updatedAt) + 7 * DAY).toISOString(), locale).split(",")[0] : null;
  const repeated = acc
    .filter((r) => r.moves7d.toExchange + r.moves7d.fromExchange >= 2)
    .sort((a, b) => b.moves7d.toExchange + b.moves7d.fromExchange - (a.moves7d.toExchange + a.moves7d.fromExchange))
    .slice(0, 10);

  // ---------------------------------------------------------------- exchange flows (7 days)
  const flowDays = [...new Set(data.flows.map((f) => f.date))].sort().slice(-7);
  const week = data.flows.filter((f) => flowDays.includes(f.date));
  const exchanges = [...new Set(week.map((f) => f.exchange))].sort();
  const byExchange = exchanges.map((ex) => {
    const rows = week.filter((f) => f.exchange === ex);
    const inUsd = rows.reduce((s, f) => s + f.inUsd, 0);
    const outUsd = rows.reduce((s, f) => s + f.outUsd, 0);
    const assets = new Map<string, number>();
    for (const f of rows) assets.set(f.asset, (assets.get(f.asset) ?? 0) + f.inUsd - f.outUsd);
    const topAssets = [...assets]
      .filter(([, v]) => Math.abs(v) >= 1000)
      .sort((a, b) => Math.abs(b[1]) - Math.abs(a[1]))
      .slice(0, 4);
    const daily = flowDays.map((d) => {
      const r = rows.filter((f) => f.date === d);
      return { d, inUsd: r.reduce((s, f) => s + f.inUsd, 0), outUsd: r.reduce((s, f) => s + f.outUsd, 0) };
    });
    return { ex, inUsd, outUsd, topAssets, daily, max: Math.max(1, ...daily.map((x) => Math.max(x.inUsd, x.outUsd))) };
  });
  const netAll = byExchange.reduce((s, e) => s + e.inUsd - e.outUsd, 0);

  const chainsLive = CHAIN_ORDER.filter((c) => data.states[c]);
  const navCards = [
    { id: "live", icon: Waves, color: "text-sky-300", sub: t("navSub.live", { count: day.length }) },
    { id: "wallets", icon: WalletIcon, color: "text-violet-300", sub: t("navSub.wallets", { count: tiered.length }) },
    { id: "accumulation", icon: TrendingUp, color: "text-emerald-300", sub: withHistory.length ? t("navSub.accumulation", { count: accumulating.length + distributing.length }) : firstSignal ? t("navSub.accumulationSoon", { date: firstSignal }) : "—" },
    { id: "flows", icon: Building2, color: "text-amber-300", sub: byExchange.length ? t(netAll > 0 ? "navSub.flowsIn" : "navSub.flowsOut", { value: usd(Math.abs(netAll)) }) : "—" },
  ] as const;

  const tSeo = await getTranslations("seo");

  return (
    <>
      <PageJsonLd
        locale={locale}
        trail={[{ name: tSeo("crumb.whales"), segments: ["whales"] }]}
        extra={[
          datasetLd({
            locale,
            path: localePath(locale, "whales"),
            name: t("metaTitle").replace(/\s*\|\s*DefiBlaze\s*$/, ""),
            description: `${t("metaDescription")} ${tSeo("datasetNote")}`,
            dateModified: data.updatedAt,
          }),
        ]}
      />
      <Header />
      <main className="mx-auto max-w-[1240px] px-4 py-8 sm:px-6 sm:py-10">
        {/* ---------- Hero: title, numbers and sections on the left; the ocean with the day's biggest moves ---------- */}
        <section className="whale-hero panel relative px-5 py-8 sm:px-8 sm:py-10" aria-labelledby="whales-title">
          <span className="whale-glow whale-glow-a" aria-hidden="true" />
          <span className="whale-glow whale-glow-b" aria-hidden="true" />
          <div className="grid items-center gap-8 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
            <div className="min-w-0">
              <p className="fade-up inline-flex items-center gap-2 rounded-full border border-border bg-bg/40 px-3 py-1 text-[12px] font-medium text-muted backdrop-blur">
                <span className="whale-new-dot" aria-hidden="true" />
                {t("eyebrow")}
              </p>
              <h1 id="whales-title" className="fade-up mt-4 text-[34px] font-semibold leading-[1.05] tracking-tight sm:text-[52px]" style={{ ["--d" as string]: "80ms" }}>
                <span className="whale-title-shine">{t("title")}</span>
              </h1>
              <p className="fade-up mt-4 max-w-[560px] text-[15px] leading-relaxed text-[var(--body-strong)]" style={{ ["--d" as string]: "160ms" }}>
                {t("lead", { min: minLabel })}
              </p>
              <div className="fade-up mt-3 flex flex-wrap items-center gap-2 text-[12px] text-muted" style={{ ["--d" as string]: "200ms" }}>
                {data.updatedAt ? <span>{t("updated", { date: formatDateTimeUtc(data.updatedAt, locale) })}</span> : null}
                {chainsLive.map((c) => (
                  <span key={c} className="inline-flex items-center gap-1.5 rounded-full border border-border bg-surface-2/50 px-2.5 py-0.5">
                    <ChainDot chain={c} />
                    {CHAIN_META[c].name}
                  </span>
                ))}
              </div>

              <dl className="fade-up mt-6 grid grid-cols-2 gap-2.5" style={{ ["--d" as string]: "260ms" }}>
                {kpis.map((k) => (
                  <div key={k.k} className="whale-card rounded-2xl border border-border bg-bg/45 px-4 py-3 backdrop-blur">
                    <dt className="flex items-center gap-1.5 text-[11.5px] text-muted">
                      <k.icon className="size-3.5" aria-hidden="true" />
                      {t(`kpi.${k.k}`)}
                    </dt>
                    <dd className={`mt-0.5 text-[26px] font-semibold tabular-nums tracking-tight ${k.cls}`}>
                      <CountUp value={k.v} format={k.spec} durationMs={900} />
                    </dd>
                  </div>
                ))}
              </dl>
              <p className="mt-2 text-[11.5px] text-muted">{t("kpiNote")}</p>
            </div>

            <div className="fade-up min-w-0" style={{ ["--d" as string]: "200ms" }}>
              <OceanScene whales={whales} label={t("oceanLabel")} />
              <p className="mt-2 text-center text-[11.5px] text-muted">{t("oceanNote")}</p>
            </div>
          </div>

          {/* Section cards: jump to each block, with its headline number. */}
          <nav aria-label={t("sectionsLabel")} className="mt-8 grid grid-cols-2 gap-2.5 lg:grid-cols-4">
            {navCards.map((c, i) => (
              <a key={c.id} href={`#${c.id}`} className="whale-card fade-up group flex items-center gap-3 rounded-2xl border border-border bg-bg/45 px-3 py-3 backdrop-blur sm:px-4" style={{ ["--d" as string]: `${320 + i * 60}ms` }}>
                <span className="hidden size-9 shrink-0 items-center justify-center rounded-xl border border-border bg-surface-2/70 sm:inline-flex">
                  <c.icon className={`size-4.5 ${c.color}`} aria-hidden="true" />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="flex items-center gap-1.5 text-[13.5px] font-semibold leading-snug text-text sm:text-[14px]">
                    <c.icon className={`size-3.5 shrink-0 sm:hidden ${c.color}`} aria-hidden="true" />
                    {t(`sections.${c.id}`)}</span>
                  <span className="mt-0.5 block text-[11.5px] leading-snug text-muted">{c.sub}</span>
                </span>
                <ArrowDown className="hidden size-4 shrink-0 text-muted sm:block transition-transform group-hover:translate-y-0.5 group-hover:text-text" aria-hidden="true" />
              </a>
            ))}
          </nav>
        </section>

        {/* ---------- This week's accumulation ---------- */}
        <Reveal>
          <WeeklyAccumulation weekly={weekly} locale={locale} />
        </Reveal>

        {/* ---------- Live transactions ---------- */}
        <Reveal as="section" className="mt-14 scroll-mt-28">
          <div id="live" className="scroll-mt-28" aria-labelledby="live-title">
            <SectionHead id="live-title" icon={Waves} color="text-sky-300" eyebrow={t("eyebrows.live")} title={t("sections.live")} note={t("liveNote", { min: minLabel })} />
            <WhaleFeed rows={feed} />
          </div>
        </Reveal>

        {/* ---------- Whale wallets ---------- */}
        <Reveal as="section" className="mt-14">
          <div id="wallets" className="scroll-mt-28" aria-labelledby="wallets-title">
            <SectionHead id="wallets-title" icon={WalletIcon} color="text-violet-300" eyebrow={t("eyebrows.wallets")} title={t("sections.wallets")} note={t("walletsNote")} />
            <dl className="grid grid-cols-2 gap-2.5 lg:grid-cols-4">
              {TIERS.map((x) => (
                <div key={x.id} className={`whale-card rounded-2xl border p-4 ${TIER_STYLE[x.id]}`}>
                  <dt className="text-[13px] font-semibold">{t(`tier.${x.id}`)}</dt>
                  <dd className="mt-1 text-[28px] font-semibold tabular-nums text-text">
                    <CountUp value={tierCount[x.id]} format={{ kind: "compact" }} />
                  </dd>
                  <dd className="text-[11.5px] opacity-80">{t(`tierRange.${x.id}`)}</dd>
                </div>
              ))}
            </dl>
            {topWallets.length ? (
              <div className="mt-4 overflow-x-auto rounded-2xl border border-border bg-surface/40">
                <table className="w-full min-w-[760px] text-left text-[13px]">
                  <thead className="bg-surface-2/60 text-[11px] uppercase tracking-wider text-muted">
                    <tr>
                      <th className="px-4 py-3 font-medium">#</th>
                      <th className="px-4 py-3 font-medium">{t("table.wallet")}</th>
                      <th className="px-4 py-3 font-medium">{t("table.tier")}</th>
                      <th className="px-4 py-3 text-right font-medium">{t("table.value")}</th>
                      <th className="px-4 py-3 font-medium">{t("table.holds")}</th>
                      <th className="px-4 py-3 font-medium">{t("table.lastMove")}</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border">
                    {topWallets.map((w, i) => (
                      <tr key={`${w.chain}:${w.address}`} className="whale-row">
                        <td className="px-4 py-3 tabular-nums text-muted">{i + 1}</td>
                        <td className="px-4 py-3">
                          <a href={CHAIN_META[w.chain].address + w.address} target="_blank" rel="noopener noreferrer nofollow" className="inline-flex items-center gap-2 hover:text-text" title={w.address}>
                            <ChainDot chain={w.chain} />
                            <span className="font-mono text-[12px] text-[var(--body-strong)]">{shortAddress(w.address)}</span>
                          </a>
                        </td>
                        <td className="px-4 py-3">{w.tier ? <span className={`rounded-full border px-2 py-0.5 text-[11.5px] font-medium ${TIER_STYLE[w.tier]}`}>{t(`tier.${w.tier}`)}</span> : null}</td>
                        <td className="px-4 py-3 text-right text-[14px] font-semibold tabular-nums text-text">{usd(w.valueUsd)}</td>
                        <td className="px-4 py-3">
                          <span className="flex flex-wrap gap-1.5">
                            {w.balances.slice(0, 3).map((b) => (
                              <span key={b.asset} className="inline-flex items-center gap-1.5 rounded-full bg-surface-2 py-0.5 pl-0.5 pr-2 text-[11.5px] text-[var(--body-strong)]">
                                <AssetIcon asset={b.asset} size={16} />
                                {b.asset} <span className="text-muted">{usd(b.usd)}</span>
                              </span>
                            ))}
                          </span>
                        </td>
                        <td className="px-4 py-3 text-[12px] text-muted">{formatDateTimeUtc(w.lastMoveAt, locale)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : (
              <p className="panel mt-4 p-5 text-[14px] text-muted">{t("walletsEmpty")}</p>
            )}
          </div>
        </Reveal>

        {/* ---------- Accumulation tracker ---------- */}
        <Reveal as="section" className="mt-14">
          <div id="accumulation" className="scroll-mt-28" aria-labelledby="acc-title">
            <SectionHead id="acc-title" icon={TrendingUp} color="text-emerald-300" eyebrow={t("eyebrows.accumulation")} title={t("sections.accumulation")} note={t("accNote", { min: usd(SIGNAL_MIN_USD), share: SIGNAL_MIN_SHARE * 100 })} />
            {withHistory.length ? (
              <div className="grid gap-3 lg:grid-cols-2">
                {[
                  { key: "accumulating", list: accumulating, icon: TrendingUp, cls: "text-emerald-300", bar: "bg-emerald-400/60" },
                  { key: "distributing", list: distributing, icon: TrendingDown, cls: "text-rose-300", bar: "bg-rose-400/60" },
                ].map((b) => {
                  const max = Math.max(1, ...b.list.map((r) => Math.abs(r.d7.usd)));
                  return (
                    <div key={b.key} className="whale-card panel p-5">
                      <h3 className="flex items-center gap-2 text-[15px] font-semibold">
                        <b.icon className={`size-4 ${b.cls}`} aria-hidden="true" />
                        {t(`signal.${b.key}`)}
                      </h3>
                      {b.list.length ? (
                        <ul className="mt-3 space-y-2.5">
                          {b.list.map((r) => (
                            <li key={`${r.chain}:${r.address}`} className="text-[13px]">
                              <div className="flex items-center justify-between gap-3">
                                <a href={CHAIN_META[r.chain].address + r.address} target="_blank" rel="noopener noreferrer nofollow" className="inline-flex min-w-0 items-center gap-2" title={r.address}>
                                  <ChainDot chain={r.chain} />
                                  <span className="truncate font-mono text-[12px] text-[var(--body-strong)]">{shortAddress(r.address)}</span>
                                </a>
                                <span className="flex items-center gap-1.5 text-[12.5px]">
                                  {r.d7.changes
                                    .filter((c) => Math.abs(c.usd) >= 1000)
                                    .slice(0, 2)
                                    .map((c) => (
                                      <AssetIcon key={c.asset} asset={c.asset} size={16} />
                                    ))}
                                  <span className={`font-semibold tabular-nums ${b.cls}`}>
                                    {r.d7.usd > 0 ? "+" : "−"}
                                    {usd(Math.abs(r.d7.usd))}
                                  </span>
                                </span>
                              </div>
                              <div className="mt-1 h-1 overflow-hidden rounded-full bg-surface-2">
                                <span className={`block h-full rounded-full ${b.bar}`} style={{ width: `${(Math.abs(r.d7.usd) / max) * 100}%` }} />
                              </div>
                            </li>
                          ))}
                        </ul>
                      ) : (
                        <p className="mt-3 text-[13px] text-muted">{t("signalNone")}</p>
                      )}
                    </div>
                  );
                })}
              </div>
            ) : (
              <div className="panel relative overflow-hidden p-5">
                <p className="flex items-center gap-3 text-[14px] text-[var(--body-strong)]">
                  <span className="whale-new-dot" aria-hidden="true" />
                  {firstSignal ? t("accFilling", { date: firstSignal }) : t("accEmpty")}
                </p>
              </div>
            )}

            <div className="panel mt-3 p-5">
              <h3 className="flex items-center gap-2 text-[15px] font-semibold">
                <Repeat className="size-4 text-[var(--accent-magenta)]" aria-hidden="true" />
                {t("repeatedTitle")}
              </h3>
              <p className="mt-1 text-[12.5px] text-muted">{t("repeatedNote")}</p>
              {repeated.length ? (
                <ul className="mt-3 grid gap-2 sm:grid-cols-2">
                  {repeated.map((r) => (
                    <li key={`${r.chain}:${r.address}`} className="whale-card flex items-center justify-between gap-3 rounded-xl border border-border bg-surface-2/50 px-3 py-2.5 text-[13px]">
                      <a href={CHAIN_META[r.chain].address + r.address} target="_blank" rel="noopener noreferrer nofollow" className="inline-flex min-w-0 items-center gap-2" title={r.address}>
                        <ChainDot chain={r.chain} />
                        <span className="truncate font-mono text-[12px] text-[var(--body-strong)]">{shortAddress(r.address)}</span>
                      </a>
                      <span className="text-right text-[12.5px] text-muted">
                        {r.moves7d.toExchange ? <span className="text-rose-200">{t("repeatedTo", { count: r.moves7d.toExchange })}</span> : null}
                        {r.moves7d.toExchange && r.moves7d.fromExchange ? " · " : null}
                        {r.moves7d.fromExchange ? <span className="text-emerald-200">{t("repeatedFrom", { count: r.moves7d.fromExchange })}</span> : null}
                        <span className="block">{r.moves7d.exchanges.join(", ")}</span>
                      </span>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="mt-3 text-[13px] text-muted">{t("repeatedNone")}</p>
              )}
            </div>
          </div>
        </Reveal>

        {/* ---------- Exchange flows ---------- */}
        <Reveal as="section" className="mt-14">
          <div id="flows" className="scroll-mt-28" aria-labelledby="flows-title">
            <SectionHead id="flows-title" icon={Building2} color="text-amber-300" eyebrow={t("eyebrows.flows")} title={t("sections.flows")} note={t("flowsNote", { days: flowDays.length })} />
            {byExchange.length ? (
              <div className="grid gap-3 lg:grid-cols-2">
                {byExchange.map((e) => {
                  const net = e.inUsd - e.outUsd;
                  const share = e.inUsd + e.outUsd > 0 ? (e.inUsd / (e.inUsd + e.outUsd)) * 100 : 50;
                  return (
                    <div key={e.ex} className="whale-card panel p-5">
                      <div className="flex items-baseline justify-between gap-3">
                        <h3 className="text-[19px] font-semibold">{e.ex}</h3>
                        <span className={`text-[13px] font-semibold tabular-nums ${net > 0 ? "text-rose-200" : "text-emerald-200"}`}>{t(net > 0 ? "flows.netIn" : "flows.netOut", { value: usd(Math.abs(net)) })}</span>
                      </div>
                      <dl className="mt-3 grid grid-cols-2 gap-2 text-[12.5px]">
                        <div className="rounded-xl bg-rose-400/[0.08] px-3 py-2">
                          <dt className="flex items-center gap-1 text-muted">
                            <ArrowUpRight className="size-3" aria-hidden="true" />
                            {t("flows.in")}
                          </dt>
                          <dd className="text-[20px] font-semibold tabular-nums text-rose-200">{usd(e.inUsd)}</dd>
                        </div>
                        <div className="rounded-xl bg-emerald-400/[0.08] px-3 py-2">
                          <dt className="flex items-center gap-1 text-muted">
                            <ArrowDownLeft className="size-3" aria-hidden="true" />
                            {t("flows.out")}
                          </dt>
                          <dd className="text-[20px] font-semibold tabular-nums text-emerald-200">{usd(e.outUsd)}</dd>
                        </div>
                      </dl>
                      {/* Tug of war: share of in vs out. */}
                      <div className="mt-3 flex h-2 overflow-hidden rounded-full bg-surface-2" aria-hidden="true">
                        <span className="whale-bar-in block h-full bg-rose-400/70" style={{ width: `${share}%`, transformOrigin: "left" }} />
                        <span className="block h-full flex-1 bg-emerald-400/70" />
                      </div>
                      {/* Daily bars: in (rose, up) and out (green, down) per day; from two days of data. */}
                      {e.daily.length > 1 ? (
                        <div className="mt-4 flex h-28 items-center gap-1.5" role="img" aria-label={t("flows.chartLabel", { exchange: e.ex })}>
                          {e.daily.map((d, i) => (
                            <div key={d.d} className="flex h-full flex-1 flex-col items-center" title={`${d.d}: ${t("flows.in")} ${usd(d.inUsd)} · ${t("flows.out")} ${usd(d.outUsd)}`}>
                              <div className="flex w-full flex-1 items-end justify-center">
                                <span className="whale-bar-in w-full max-w-[22px] rounded-t bg-rose-400/70" style={{ height: `${(d.inUsd / e.max) * 100}%`, animationDelay: `${i * 70}ms` }} />
                              </div>
                              <div className="h-px w-full bg-border-strong" />
                              <div className="flex w-full flex-1 items-start justify-center">
                                <span className="whale-bar-out w-full max-w-[22px] rounded-b bg-emerald-400/70" style={{ height: `${(d.outUsd / e.max) * 100}%`, animationDelay: `${i * 70}ms` }} />
                              </div>
                              <span className="mt-1 text-[10px] tabular-nums text-muted">{d.d.slice(8)}</span>
                            </div>
                          ))}
                        </div>
                      ) : null}
                      <ul className="mt-4 flex flex-wrap items-center gap-1.5 text-[12px]">
                        <li className="text-muted">{t("flows.netByAsset")}</li>
                        {e.topAssets.map(([asset, v]) => (
                          <li key={asset} className="inline-flex items-center gap-1.5 rounded-full bg-surface-2 py-0.5 pl-0.5 pr-2">
                            <AssetIcon asset={asset} size={16} />
                            <span className="font-semibold text-text">{asset}</span>
                            <span className={v > 0 ? "text-rose-200" : "text-emerald-200"}>
                              {v > 0 ? "+" : "−"}
                              {usd(Math.abs(v))}
                            </span>
                          </li>
                        ))}
                      </ul>
                    </div>
                  );
                })}
              </div>
            ) : (
              <p className="panel p-5 text-[14px] text-muted">{t("flowsEmpty")}</p>
            )}
          </div>
        </Reveal>

        {/* ---------- Method + disclaimer ---------- */}
        <Reveal as="section" className="mt-14">
          <div id="method" className="panel scroll-mt-28 p-5 text-[13px] leading-relaxed text-muted sm:p-6" aria-labelledby="method-title">
            <h2 id="method-title" className="flex items-center gap-2 text-[15px] font-semibold text-text">
              <Info className="size-4" aria-hidden="true" />
              {t("methodTitle")}
            </h2>
            <ul className="mt-3 list-disc space-y-1.5 pl-5">
              {(["threshold", "eth", "bsc", "btc", "sol", "hype", "xlm", "exchanges", "tiers", "accumulation", "delay"] as const).map((k) => (
                <li key={k}>{t(`method.${k}`, { min: minLabel })}</li>
              ))}
            </ul>
            <p className="mt-4 rounded-lg border border-amber-300/20 bg-amber-300/[0.06] p-3 text-amber-100/90">{t("disclaimer")}</p>
          </div>
        </Reveal>
      </main>
      <Footer showMethodology={false} />
    </>
  );
}
