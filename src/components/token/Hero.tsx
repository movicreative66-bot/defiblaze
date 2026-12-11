import { getLocale, getTranslations } from "next-intl/server";
import type { AppLocale } from "@/i18n/routing";
import type { Kpis } from "@/lib/schemas";
import type { TokenConfig } from "@/tokens";
import { ChangeBadge } from "../ui/ChangeBadge";
import { CountUp } from "../ui/CountUp";
import { TokenBadge } from "../ui/TokenBadge";

export async function Hero({ token, price }: { token: TokenConfig; price: Kpis["market"]["price"] }) {
  const t = await getTranslations("hero");
  const locale = (await getLocale()) as AppLocale;

  return (
    <section className="flex flex-col gap-4 py-6 sm:flex-row sm:items-center sm:justify-between sm:py-8">
      <div className="flex min-w-0 items-center gap-3.5">
        <TokenBadge symbol={token.symbol} color={token.brandColor} logo={token.logo} size={48} />
        <div className="min-w-0">
          <h1 className="flex items-baseline gap-2 text-2xl font-semibold tracking-tight sm:text-[28px]">
            {token.name}
            <span className="text-base font-medium text-muted">{token.symbol}</span>
          </h1>
          <p className="mt-0.5 text-sm text-muted">{token.description[locale]}</p>
        </div>
      </div>
      <div className="flex items-baseline gap-3 sm:flex-col sm:items-end sm:gap-1">
        <span className="text-xs text-muted">{t("price", { symbol: token.symbol })}</span>
        <div className="flex items-baseline gap-2.5">
          <CountUp
            value={price.value}
            format={{ kind: "usd", digits: price.value < 1 ? 4 : 2 }}
            className="num text-2xl font-semibold sm:text-3xl"
          />
          <span className="flex items-center gap-1 text-sm">
            <ChangeBadge change={price.change} locale={locale} />
            <span className="text-xs text-muted">{t("change24h")}</span>
          </span>
        </div>
      </div>
    </section>
  );
}
