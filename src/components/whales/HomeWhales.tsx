import { ArrowDownLeft, ArrowRight, ArrowUpRight, Fish } from "lucide-react";
import { getLocale, getTranslations } from "next-intl/server";
import { Link } from "@/i18n/navigation";
import type { AppLocale } from "@/i18n/routing";
import { formatNumber, formatUsdCompact } from "@/lib/format";
import { loadWhales } from "@/lib/whales-data";
import { WhaleShape } from "./OceanScene";
import { CHAIN_META, KIND_STYLE, shortAddress } from "./whaleUi";

const DAY = 86400_000;

/** Home block: the last 24 hours of whale moves in four numbers, the biggest move, and a link to /whales. */
export async function HomeWhales() {
  const t = await getTranslations("whales");
  const locale = (await getLocale()) as AppLocale;
  const data = loadWhales();
  if (!data.updatedAt) return null;
  const ref = Date.parse(data.updatedAt);
  const day = data.moves.filter((m) => Date.parse(m.time) >= ref - DAY);
  const usd = (v: number) => formatUsdCompact(v, locale);
  const toEx = day.filter((m) => m.toExchange && m.toExchange !== m.fromExchange).reduce((s, m) => s + m.usd, 0);
  const fromEx = day.filter((m) => m.fromExchange && m.toExchange !== m.fromExchange).reduce((s, m) => s + m.usd, 0);
  const biggest = [...day].sort((a, b) => b.usd - a.usd)[0];
  const side = (exchange: string | null, address: string) => exchange ?? shortAddress(address);

  return (
    <section className="whale-hero home-whale-box panel relative isolate mb-6 overflow-hidden p-5 sm:p-6" aria-labelledby="home-whales-title">
      <span className="whale-glow whale-glow-a" aria-hidden="true" />
      <span className="home-whale-swim" aria-hidden="true">
        <span className="ocean-whale-bob">
          <WhaleShape color="#38bdf8" className="ocean-whale-shape" />
        </span>
      </span>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 id="home-whales-title" className="flex items-center gap-2 text-[17px] font-semibold">
          <Fish className="size-5 text-sky-300" aria-hidden="true" />
          {t("home.title")}
        </h2>
        <Link href="/whales" className="inline-flex items-center gap-1.5 rounded-full border border-border bg-bg/40 px-3 py-1 text-[13px] font-medium text-[var(--body-strong)] hover:border-sky-400/60 hover:text-text">
          {t("home.cta")}
          <ArrowRight className="size-3.5" aria-hidden="true" />
        </Link>
      </div>
      {day.length ? (
        <div className="mt-4 grid gap-3 lg:grid-cols-[minmax(0,1.2fr)_minmax(0,1fr)]">
          <dl className="grid grid-cols-2 gap-2 sm:grid-cols-4 lg:grid-cols-2">
            {[
              { k: "moves", v: formatNumber(day.length, locale), cls: "text-text", icon: null },
              { k: "volume", v: usd(day.reduce((s, m) => s + m.usd, 0)), cls: "text-text", icon: null },
              { k: "toExchanges", v: usd(toEx), cls: "text-rose-200", icon: ArrowUpRight },
              { k: "fromExchanges", v: usd(fromEx), cls: "text-emerald-200", icon: ArrowDownLeft },
            ].map((k) => (
              <div key={k.k} className="whale-card rounded-xl border border-border bg-bg/50 px-3 py-2.5 backdrop-blur">
                <dt className="flex items-center gap-1 text-[11.5px] text-muted">
                  {k.icon ? <k.icon className="size-3" aria-hidden="true" /> : null}
                  {t(`kpi.${k.k}`)}
                </dt>
                <dd className={`text-[19px] font-semibold tabular-nums ${k.cls}`}>{k.v}</dd>
              </div>
            ))}
          </dl>
          {biggest ? (
            <div className="whale-card rounded-xl border border-border bg-bg/50 p-4 backdrop-blur">
              <p className="text-[11.5px] text-muted">{t("home.biggest")}</p>
              <p className="mt-1 text-[22px] font-semibold tabular-nums text-text">
                {formatNumber(biggest.amount, locale, biggest.amount >= 1000 ? 0 : 2)} <span className="text-[var(--body-strong)]">{biggest.asset}</span>
              </p>
              <p className="text-[13px] tabular-nums text-muted">
                {usd(biggest.usd)} · {CHAIN_META[biggest.chain].name}
              </p>
              <p className="mt-2 flex flex-wrap items-center gap-1.5 text-[13px]">
                <span className="font-medium text-[var(--body-strong)]">{side(biggest.fromExchange, biggest.from)}</span>
                <ArrowRight className="size-3.5 text-muted" aria-hidden="true" />
                <span className="font-medium text-[var(--body-strong)]">{side(biggest.toExchange, biggest.to)}</span>
                <span className={`ml-auto rounded-full border px-2 py-0.5 text-[11.5px] font-medium ${KIND_STYLE[biggest.kind]}`}>{t(`kind.${biggest.kind}`)}</span>
              </p>
            </div>
          ) : null}
        </div>
      ) : (
        <p className="mt-3 text-[13px] text-muted">{t("home.none")}</p>
      )}
    </section>
  );
}
