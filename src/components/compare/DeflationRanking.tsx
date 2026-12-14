import { getTranslations } from "next-intl/server";
import type { AppLocale } from "@/i18n/routing";
import { formatCompact, formatDay, formatPct, formatUsdCompact } from "@/lib/format";
import { localePath } from "@/lib/site";
import type { DeflationRanking as Ranking, DeflationRow } from "@/lib/supply-compare";
import { TokenBadge } from "../ui/TokenBadge";
import { Panel } from "../ui/Panel";

const GRID = "md:grid-cols-[28px_170px_minmax(0,1fr)_150px_150px]";

/**
 * Which coin shrank most this calendar year: supply change since Jan 1 (net of issuance for the
 * coins that issue), with what was burned. Coins measured only since later in the year go below,
 * unranked.
 */
export async function DeflationRanking({ ranking, locale }: { ranking: Ranking; locale: AppLocale }) {
  const t = await getTranslations("deflationRanking");
  const { year, ranked, partial } = ranking;
  const max = Math.max(...[...ranked, ...partial].map((r) => Math.abs(r.changePct)), 0.01);
  const signed = (v: number) => `${v > 0 ? "+" : v < 0 ? "−" : ""}${formatPct(Math.abs(v), locale, 2)}`;
  const lastDay = ranked.map((r) => r.to).sort().at(-1);

  const row = (r: DeflationRow, rank: number | null) => {
    const shrinking = r.changePct < 0;
    return (
      <a
        href={localePath(locale, r.id)}
        className={`grid grid-cols-[28px_minmax(0,1fr)] items-center gap-x-4 gap-y-2 rounded-xl px-2 py-3 transition-colors hover:bg-surface-2 ${GRID}`}
      >
        <span className={`text-[15px] font-semibold tabular-nums ${rank !== null && rank <= 3 && shrinking ? "text-blaze-3" : "text-muted"}`}>
          {rank ?? "·"}
        </span>
        <span className="flex items-center gap-2">
          <TokenBadge symbol={r.symbol} color={r.color} logo={r.logo} size={28} />
          <span>
            <span className="block text-[14px] font-semibold text-text">{r.symbol}</span>
            <span className="block text-[11px] text-muted">{r.name}</span>
          </span>
        </span>
        <span className="col-span-2 min-w-0 md:col-span-1">
          <span className="flex items-baseline justify-between gap-3 text-[12px] text-muted">
            <span className={`text-[17px] font-semibold tabular-nums ${shrinking ? "text-text" : "text-muted"}`}>
              {r.estimated ? "≈ " : ""}
              {signed(r.changePct)}
            </span>
            <span>{shrinking ? t("shrank") : r.changePct > 0 ? t("grew") : t("flat")}</span>
          </span>
          <span className="mt-1.5 block h-2.5 rounded-full bg-surface-2">
            <span
              className="block h-2.5 rounded-full"
              style={{
                width: `${r.changePct === 0 ? 0 : Math.max((Math.abs(r.changePct) / max) * 100, 1.5)}%`,
                background: shrinking ? "var(--blaze-gradient)" : "var(--chart-contrast)",
              }}
            />
          </span>
          {rank === null ? (
            <span className="mt-1 block text-[11px] text-muted">{t("measuredSince", { date: formatDay(r.from, locale, "medium") })}</span>
          ) : null}
        </span>
        <span className="col-span-2 flex justify-between text-[13px] tabular-nums md:col-span-1 md:block md:text-right">
          <span className="text-muted md:hidden">{t("out")}</span>
          <span>
            {r.bought > 0 ? (
              <>
                <span className="block text-text">≈ {formatCompact(r.bought + r.burned, locale)} {r.symbol}</span>
                <span className="block text-[11px] text-muted">{t("boughtLine")}</span>
              </>
            ) : (
              <>
                <span className="block text-text">
                  {r.burned > 0 ? `${r.burnedFrom ? "≈ " : ""}${formatCompact(r.burned, locale)} ${r.symbol}` : t("none")}
                </span>
                <span className="block text-[11px] text-muted">
                  {r.burned > 0 ? t("burnedLine", { value: formatUsdCompact(r.burnedUsd, locale) }) : ""}
                </span>
                {r.burnedFrom ? (
                  <span className="block text-[11px] text-muted">{t("exactSince", { date: formatDay(r.burnedFrom, locale, "medium") })}</span>
                ) : null}
              </>
            )}
          </span>
        </span>
        <span className="col-span-2 flex justify-between text-[13px] tabular-nums md:col-span-1 md:block md:text-right">
          <span className="text-muted md:hidden">{t("in")}</span>
          <span>
            {r.net ? (
              <>
                <span className="block text-text">
                  {r.id === "eth" ? "≈ " : ""}
                  {formatCompact(r.issued, locale)} {r.symbol}
                </span>
                <span className="block text-[11px] text-muted">{t("issuanceLine")}</span>
              </>
            ) : r.unlocked !== null && r.unlockedFrom ? (
              <>
                <span className="block text-text">
                  {formatCompact(r.unlocked, locale)} {r.symbol}
                </span>
                <span className="block text-[11px] text-muted">
                  {r.unlockSource === "wallet"
                    ? t("unlockWallet", { date: formatDay(r.unlockedFrom, locale, "medium") })
                    : t("unlockSince", { date: formatDay(r.unlockedFrom, locale, "medium") })}
                </span>
              </>
            ) : (
              <span className="text-muted">{t("nothingIn")}</span>
            )}
          </span>
        </span>
      </a>
    );
  };

  return (
    <Panel
      id="deflation-ranking"
      title={t("title", { year })}
      subtitle={t("subtitle", { year, date: lastDay ? formatDay(lastDay, locale, "medium") : "" })}
      blaze
    >
      <div className={`mt-1 hidden gap-x-4 px-2 text-[11px] uppercase tracking-[0.1em] text-muted/80 md:grid ${GRID}`} aria-hidden="true">
        <span>#</span>
        <span>{t("coin")}</span>
        <span>{t("change", { year })}</span>
        <span className="text-right">{t("out")}</span>
        <span className="text-right">{t("in")}</span>
      </div>
      <ol className="mt-2 space-y-1">
        {ranked.map((r, i) => (
          <li key={r.id}>{row(r, i + 1)}</li>
        ))}
      </ol>
      {partial.length > 0 ? (
        <div className="mt-5 border-t border-border pt-4">
          <h3 className="px-2 text-[12px] font-semibold uppercase tracking-[0.12em] text-muted">{t("partialTitle")}</h3>
          <p className="mt-1 px-2 text-[12px] text-muted">{t("partialSubtitle", { year })}</p>
          <ul className="mt-2 space-y-1">
            {partial.map((r) => (
              <li key={r.id}>{row(r, null)}</li>
            ))}
          </ul>
        </div>
      ) : null}
      <p className="mt-4 text-[12px] leading-relaxed text-muted">{t("note", { year })}</p>
    </Panel>
  );
}
