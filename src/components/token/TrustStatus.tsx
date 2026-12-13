import { getTranslations } from "next-intl/server";
import type { AppLocale } from "@/i18n/routing";
import { formatCompact, formatDay, formatPct, formatUsdCompact } from "@/lib/format";
import { addDays } from "@/lib/dates";
import type { AsterState, JupState, SkyState } from "@/lib/schemas";

/**
 * Buyback-trust tokens (JUP) before the first measured day: what the trust holds and what has been
 * burned, from the latest on-chain reading, and since when buybacks vs unlocks are measured.
 */
export async function TrustStatus({
  state,
  initialSupply,
  price,
  symbol,
  locale,
}: {
  state: JupState;
  initialSupply: number;
  price: number;
  symbol: string;
  locale: AppLocale;
}) {
  const t = await getTranslations("supplyBalance");
  const last = state.snapshots[Object.keys(state.snapshots).sort().at(-1)!];
  const burned = initialSupply - last.supply;
  const tiles = [
    {
      label: t("pendingTrust"),
      value: `${formatCompact(last.trust, locale)} ${symbol}`,
      line: [
        last.circulating ? t("pendingOfCirculating", { pct: formatPct((last.trust / last.circulating) * 100, locale, 1) }) : null,
        `≈ ${formatUsdCompact(last.trust * price, locale)}`,
      ]
        .filter(Boolean)
        .join(" · "),
    },
    {
      label: t("pendingBurned"),
      value: `${formatCompact(burned, locale)} ${symbol}`,
      line: t("pendingOfInitial", { pct: formatPct((burned / initialSupply) * 100, locale, 1), initial: formatCompact(initialSupply, locale) }),
    },
    {
      label: t("pendingMeasuring"),
      value: formatDay(state.measuredFrom, locale, "medium"),
      line: t("pendingMeasuringLine"),
    },
  ];
  return <StatusTiles tiles={tiles} />;
}

/**
 * Burn-address tokens (ASTER) before the first measured day of unlocks: total burned, the last
 * burn, and since when burns vs unlocks are measured.
 */
export async function BurnStatus({
  state,
  maxSupply,
  price,
  symbol,
  locale,
}: {
  state: AsterState;
  maxSupply: number;
  price: number;
  symbol: string;
  locale: AppLocale;
}) {
  const t = await getTranslations("supplyBalance");
  const since = Object.keys(state.circulating).sort()[0] ?? state.coveredThrough;
  const tiles = [
    {
      label: t("pendingBurned"),
      value: `${formatCompact(state.burnedTotal, locale)} ${symbol}`,
      line: `${t("pendingOfInitial", { pct: formatPct((state.burnedTotal / maxSupply) * 100, locale, 1), initial: formatCompact(maxSupply, locale) })} · ≈ ${formatUsdCompact(state.burnedTotal * price, locale)}`,
    },
    {
      label: t("pendingLastBurn"),
      value: state.lastBurn ? `${formatCompact(state.lastBurn.amount, locale)} ${symbol}` : "—",
      line: state.lastBurn ? formatDay(state.lastBurn.date, locale, "medium") : "",
    },
    {
      label: t("pendingMeasuringBurns"),
      value: formatDay(since, locale, "medium"),
      line: t("pendingMeasuringLine"),
    },
  ];
  return <StatusTiles tiles={tiles} />;
}

/**
 * Treasury-buyback tokens (SKY) before the first measured day of unlocks: SKY bought back in the
 * last 30 days, the treasury's balance, and since when buybacks vs unlocks are measured.
 */
export async function BuybackStatus({ state, price, symbol, locale }: { state: SkyState; price: number; symbol: string; locale: AppLocale }) {
  const t = await getTranslations("supplyBalance");
  const from = addDays(state.coveredThrough, -30);
  const bought30 = Object.entries(state.bought)
    .filter(([d]) => d > from && d <= state.coveredThrough)
    .reduce((s, [, v]) => s + v, 0);
  const since = Object.keys(state.circulating).sort()[0] ?? state.coveredThrough;
  const tiles = [
    {
      label: t("pendingBought30"),
      value: `${formatCompact(bought30, locale)} ${symbol}`,
      line: t("pendingBoughtLine", { perDay: formatCompact(bought30 / 30, locale), usd: formatUsdCompact(bought30 * price, locale) }),
    },
    {
      label: t("pendingTreasury"),
      value: `${formatCompact(state.treasury, locale)} ${symbol}`,
      line: `${t("pendingOfSupply", { pct: formatPct((state.treasury / state.totalSupply) * 100, locale, 1) })} · ≈ ${formatUsdCompact(state.treasury * price, locale)}`,
    },
    {
      label: t("pendingMeasuring"),
      value: formatDay(since, locale, "medium"),
      line: t("pendingMeasuringLine"),
    },
  ];
  return <StatusTiles tiles={tiles} />;
}

function StatusTiles({ tiles }: { tiles: { label: string; value: string; line: string }[] }) {
  return (
    <div className="mb-5 grid gap-3 md:grid-cols-3">
      {tiles.map((x) => (
        <div key={x.label} className="rounded-2xl border border-border bg-surface-2/60 p-4 sm:p-5">
          <p className="text-[12px] font-medium uppercase tracking-[0.12em] text-muted">{x.label}</p>
          <p className="mt-2 text-[26px] font-semibold leading-tight tracking-tight tabular-nums text-text">{x.value}</p>
          <p className="mt-1.5 text-[12px] leading-relaxed text-muted">{x.line}</p>
        </div>
      ))}
    </div>
  );
}
