import { ArrowDown, Flame } from "lucide-react";
import { getLocale, getTranslations } from "next-intl/server";
import type { AppLocale } from "@/i18n/routing";
import { formatCompact, formatUsdCompact } from "@/lib/format";
import type { Kpis } from "@/lib/schemas";
import type { TokenConfig } from "@/tokens";
import { ChangeBadge } from "../ui/ChangeBadge";
import { CountUp } from "../ui/CountUp";
import { TokenBadge } from "../ui/TokenBadge";
import { TokenArt } from "./TokenArt";

/** Page intro: headline, price card with the key market figures, and the token art. */
export async function Hero({ token, market }: { token: TokenConfig; market: Kpis["market"] }) {
  const t = await getTranslations("hero");
  const locale = (await getLocale()) as AppLocale;
  const price = market.price;

  const stats = [
    { label: t("marketCap"), value: formatUsdCompact(market.marketCap.value, locale) },
    { label: t("circulating"), value: formatCompact(market.circulatingSupply, locale) },
    { label: t("volume24h"), value: formatUsdCompact(market.volume24h.value, locale) },
  ];

  return (
    <section className="grid items-center gap-8 pb-8 pt-4 sm:pt-6 xl:grid-cols-[minmax(0,1fr)_auto_auto] xl:gap-10">
      <div className="min-w-0">
        <h1 className="max-w-[640px] text-[32px] font-extrabold leading-[1.08] tracking-[-0.03em] text-text sm:text-[44px]">
          {/* A chain burns on every transaction; protocols burn from their trading fees. */}
          {t.rich(token.burn.indexer === "erc20-reserve" ? "headlineReserve" : token.burn.indexer === "erc20-treasury-buyback" || token.burn.indexer === "erc20-monthly-buyback" ? "headlineRevenueBuyback" : token.burn.indexer === "spl-buyback-trust" ? "headlineBuyback" : token.burn.indexer === "eth-base-fee" || token.burn.indexer === "bsc-burn-address" || token.burn.indexer === "sol-fee-burn" ? "headlineChain" : "headline", {
            name: token.name,
            symbol: token.symbol,
            hl: (chunks) => <span className="text-blaze">{chunks}</span>,
          })}
        </h1>
        <p className="mt-4 max-w-[560px] text-[15px] leading-relaxed text-muted sm:text-base">
          {token.heroSubtitle ? token.heroSubtitle[locale] : t("subtitle", { symbol: token.symbol })}
        </p>
        <a
          href="#burn-history"
          className="bg-blaze mt-6 inline-flex items-center gap-2 rounded-xl px-5 py-3 text-sm font-semibold text-on-blaze shadow-[0_12px_30px_-10px_var(--blaze-shadow)] transition-transform hover:-translate-y-0.5"
        >
          {t(token.burn.indexer === "erc20-reserve" ? "ctaReserve" : token.burn.indexer === "erc20-monthly-buyback" ? "ctaMonthly" : "cta")}
          <ArrowDown className="size-4" aria-hidden="true" />
        </a>
      </div>

      {/* Price card + art: side by side from md, each its own grid column on xl. */}
      <div className="flex flex-col gap-6 md:flex-row md:items-center md:justify-between xl:contents">
      <div className="panel w-full p-5 sm:w-[360px]">
        <div className="flex items-center gap-3.5">
          <span className="bg-blaze flex size-12 shrink-0 items-center justify-center rounded-2xl text-on-blaze shadow-[0_10px_24px_-8px_var(--blaze-shadow)]">
            <Flame className="size-6" aria-hidden="true" />
          </span>
          <div className="min-w-0">
            <p className="flex items-center gap-1.5 text-[13px] text-muted">
              <TokenBadge symbol={token.symbol} color={token.brandColor} logo={token.logo} size={16} />
              {t("price", { symbol: token.symbol })}
            </p>
            <div className="mt-0.5 flex items-center gap-2.5">
              <CountUp
                value={price.value}
                format={{ kind: "usd", digits: price.value < 1 ? 4 : 2 }}
                className="num text-[30px] font-bold leading-tight text-text"
              />
              <span className="text-sm">
                <ChangeBadge change={price.change} locale={locale} />
              </span>
              <span className="text-xs text-muted">{t("change24h")}</span>
            </div>
          </div>
        </div>
        <dl className="mt-5 grid grid-cols-3 gap-2 border-t border-border pt-4 text-center">
          {stats.map((s) => (
            <div key={s.label} className="min-w-0">
              <dt className="truncate text-[11.5px] text-muted">{s.label}</dt>
              <dd className="num mt-1 text-[15px] font-bold text-text">{s.value}</dd>
            </div>
          ))}
        </dl>
      </div>

      <div className="hidden sm:block md:mr-6 xl:mr-0">
        <TokenArt logo={token.logo} symbol={token.symbol} color={token.brandColor} orbs={token.artOrbs} fire={token.theme === "hype" ? "mint" : token.theme === "pump" ? "green" : token.theme === "eth" ? "ice" : token.theme === "bnb" ? "gold" : token.theme === "cake" ? "cake" : token.theme === "link" ? "link" : token.theme === "sol" ? "sol" : token.theme === "jup" ? "jup" : token.theme === "aster" ? "aster" : token.theme === "sky" ? "sky" : token.theme === "syrup" ? "syrup" : "fire"} />
      </div>
      </div>
    </section>
  );
}
