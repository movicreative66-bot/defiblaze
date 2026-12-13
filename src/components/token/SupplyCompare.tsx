import { getTranslations } from "next-intl/server";
import type { AppLocale } from "@/i18n/routing";
import { formatCompact, formatPct, formatUsdCompact } from "@/lib/format";
import { localePath } from "@/lib/site";
import type { CompareRow } from "@/lib/supply-compare";
import { TokenBadge } from "../ui/TokenBadge";

/**
 * SOL vs ETH vs CAKE: yearly supply change at the last 30 days' pace as diverging bars (left =
 * shrinking, right = growing), with how much of the issuance the burn covers.
 */
export async function SupplyCompare({ rows, current, locale }: { rows: CompareRow[]; current: string; locale: AppLocale }) {
  const t = await getTranslations("supplyCompare");
  if (rows.length < 2) return null;
  const max = Math.max(...rows.map((r) => Math.abs(r.annualPct ?? 0)), 0.5);
  const pct = (v: number) => `${v >= 0 ? "+" : "−"}${formatPct(Math.abs(v), locale, 2)}`;

  return (
    <div className="mt-6 rounded-2xl border border-border bg-surface-2/40 p-4 sm:p-5">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h3 className="text-[14px] font-semibold text-text">{t("title")}</h3>
        <p className="text-[12px] text-muted">{t("subtitle")}</p>
      </div>
      <div className="mt-3 hidden gap-x-3 px-2 text-[11px] uppercase tracking-[0.12em] text-muted/80 sm:grid sm:grid-cols-[140px_minmax(0,1fr)]" aria-hidden="true">
        <span />
        <span className="grid grid-cols-2">
          <span className="pr-2 text-right">← {t("shrinks")}</span>
          <span className="pl-2">{t("grows")} →</span>
        </span>
      </div>
      <ul className="mt-2 space-y-3">
        {rows.map((r) => {
          const v = r.annualPct ?? 0;
          const width = `${(Math.abs(v) / max) * 100}%`;
          const up = v > 0;
          return (
            <li key={r.id}>
              <a
                href={localePath(locale, r.id)}
                aria-current={r.id === current ? "page" : undefined}
                className={`grid items-center gap-x-3 gap-y-2 rounded-xl px-2 py-2 transition-colors hover:bg-surface-2 sm:grid-cols-[140px_minmax(0,1fr)] ${r.id === current ? "bg-surface-2 ring-1 ring-border-strong" : ""}`}
              >
                <span className="flex items-center gap-2">
                  <TokenBadge symbol={r.symbol} color={r.color} logo={r.logo} size={26} />
                  <span className="min-w-0">
                    <span className="block text-[13px] font-semibold text-text">{r.symbol}</span>
                    <span className="block text-[11px] text-muted">{t(up ? "inflationary" : "deflationary")}</span>
                  </span>
                </span>
                <span className="min-w-0">
                  <span className="grid grid-cols-2 items-center">
                    <span className="flex h-3 justify-end border-r border-border-strong pr-0">
                      {!up ? <span className="h-3 rounded-l-full" style={{ width, background: "var(--blaze-gradient)" }} /> : null}
                    </span>
                    <span className="flex h-3">
                      {up ? <span className="h-3 rounded-r-full" style={{ width, background: r.color }} /> : null}
                    </span>
                  </span>
                  <span className="mt-1.5 flex flex-wrap items-baseline justify-between gap-x-3 text-[12px] tabular-nums text-muted">
                    <span>
                      <span className={`text-[15px] font-semibold ${up ? "text-text" : "text-blaze-3"}`}>{pct(v)}</span> {t("perYear")}
                    </span>
                    <span>
                      {t("perDay", {
                        issued: formatCompact(r.issuance, locale),
                        burned: formatCompact(r.burn, locale),
                        symbol: r.symbol,
                      })}
                    </span>
                    <span>
                      {r.coverage !== null ? t("coverage", { pct: formatPct(r.coverage, locale, r.coverage < 10 ? 2 : 1) }) : null}
                      {" · "}
                      {t("netUsd", { value: `${r.netUsd >= 0 ? "+" : "−"}${formatUsdCompact(Math.abs(r.netUsd), locale)}` })}
                    </span>
                  </span>
                </span>
              </a>
            </li>
          );
        })}
      </ul>
      <p className="mt-3 text-[11px] leading-relaxed text-muted/80">{t("note")}</p>
    </div>
  );
}
