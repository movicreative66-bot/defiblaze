import { BookOpen, CalendarClock, Banknote, Recycle, Gauge, HandCoins, Scale, Target, Vault, ChartColumnStacked, Flame, Landmark, LayoutGrid, Network, TrendingUp, Waves } from "lucide-react";
import { getLocale, getTranslations } from "next-intl/server";
import type { AppLocale } from "@/i18n/routing";
import type { TokenConfig } from "@/tokens";

/** Left navigation (desktop only): anchors to each section of the token page. */
export async function Sidebar({ token }: { token: TokenConfig }) {
  const t = await getTranslations();
  const locale = (await getLocale()) as AppLocale;
  const s = token.sections;
  const supplyItem =
    token.burn.indexer === "spl-buyback-trust"
      ? { href: "#trust", label: t("trust.title"), icon: Vault, show: true }
      : { href: "#supply-balance", label: token.supplyBalanceText?.labels?.title?.[locale] ?? t("supplyBalance.title"), icon: Scale, show: s.supplyBalance };
  const items = [
    // Tokens whose main box is issuance vs burn list it first, like the page.
    ...(token.supplyFirst ? [supplyItem] : []),
    ...(token.buybackBox ? [{ href: "#buyback-box", label: t("buybackBox.title", { symbol: token.symbol }), icon: HandCoins, show: true }] : []),
    { href: "#overview", label: t("nav.overview"), icon: LayoutGrid, show: true },
    { href: "#market", label: t("cards.marketGroup"), icon: Landmark, show: true },
    { href: "#gas-meter", label: t("gasMeter.title"), icon: Gauge, show: s.gasMeter },
    { href: "#burn-history", label: token.wording?.historyTitle?.[locale] ?? t("charts.burnHistory.title"), icon: Flame, show: s.burnHistory },
    { href: "#burn-sources", label: t("burnSources.title"), icon: Recycle, show: token.burn.indexer === "bep20-mint-burn" && !!token.burn.burnSources },
    { href: "#supply-target", label: t("supplyTarget.title"), icon: Target, show: s.supplyTarget },
    ...(token.supplyFirst ? [] : [supplyItem]),
    { href: "#burn-by-chain", label: t("charts.burnByChain.title"), icon: Network, show: s.burnByChain },
    { href: "#projection", label: t("charts.projection.title"), icon: TrendingUp, show: s.projection },
    { href: "#unlocks", label: t("unlocks.title"), icon: CalendarClock, show: s.unlocks },
    { href: "#buybacks", label: t("charts.buybacks.title"), icon: HandCoins, show: s.buybacks },
    { href: "#revenue", label: t("charts.revenue.title"), icon: Banknote, show: true },
    { href: "#tvl-volume", label: t("charts.tvlVolume.title"), icon: Waves, show: s.tvlVolume },
    { href: "#fees-coverage", label: t("charts.fees.title"), icon: ChartColumnStacked, show: s.feesCoverage },
    { href: "#volume-by-chain", label: t("charts.volumeByChain.title"), icon: Network, show: s.volumeByChain },
    { href: "#methodology", label: t("nav.methodology"), icon: BookOpen, show: true },
  ].filter((i) => i.show);

  return (
    <nav aria-label={t("nav.label")} className="sticky top-20 hidden w-[208px] shrink-0 self-start lg:block">
      <p className="px-3 pb-2 text-[11px] font-semibold uppercase tracking-[0.14em] text-muted/80">{t("nav.label")}</p>
      <ul className="space-y-0.5">
        {items.map(({ href, label, icon: Icon }) => (
          <li key={href}>
            <a
              href={href}
              className="flex items-center gap-2.5 rounded-lg px-3 py-2 text-[13px] font-medium text-muted transition-colors hover:bg-surface-2 hover:text-text"
            >
              <Icon className="size-4 shrink-0" aria-hidden="true" />
              <span className="truncate">{label}</span>
            </a>
          </li>
        ))}
      </ul>
    </nav>
  );
}
