import { getTranslations } from "next-intl/server";
import type { AppLocale } from "@/i18n/routing";
import { formatCompact, formatDay, formatPct, formatUsdCompact } from "@/lib/format";
import { localePath } from "@/lib/site";
import type { PendingRow } from "@/lib/supply-compare";
import { TokenBadge } from "../ui/TokenBadge";
import { Panel } from "../ui/Panel";

/**
 * Tokens that burn against the supply still to enter circulation: how much is pending, its value,
 * the last 30 days' burn and how many years of burns at that pace would offset it.
 */
export async function PendingUnlocks({ rows, locale }: { rows: PendingRow[]; locale: AppLocale }) {
  const t = await getTranslations("pendingUnlocks");
  const n = (v: number) => formatCompact(v, locale);
  const years = (v: number | null) =>
    v === null ? "—" : v < 1 ? t("underYear") : v > 1000 ? t("overThousand") : t("years", { n: formatCompact(v, locale) });

  return (
    <Panel id="pending-unlocks" title={t("title")} subtitle={t("subtitle")}>
      <div className="-mx-4 overflow-x-auto px-4 sm:mx-0 sm:px-0">
        <table className="w-full min-w-[760px] text-left text-[13px]">
          <thead>
            <tr className="border-b border-border text-[11px] uppercase tracking-[0.1em] text-muted">
              <th className="py-2 pr-3 font-medium">{t("token")}</th>
              <th className="px-3 py-2 font-medium">{t("pending")}</th>
              <th className="px-3 py-2 text-right font-medium">{t("value")}</th>
              <th className="px-3 py-2 text-right font-medium">{t("burned30")}</th>
              <th className="px-3 py-2 text-right font-medium">{t("offset")}</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.id} className="border-b border-border/60 last:border-0">
                <td className="py-3 pr-3">
                  <a href={localePath(locale, r.id)} className="flex items-center gap-2 hover:text-text">
                    <TokenBadge symbol={r.symbol} color={r.color} logo={r.logo} size={26} />
                    <span>
                      <span className="block font-semibold text-text">{r.symbol}</span>
                      <span className="block text-[11px] text-muted">{r.name}</span>
                    </span>
                  </a>
                </td>
                <td className="px-3 py-3">
                  {r.pendingPct < 0.05 ? (
                    <span className="text-muted">{t("allCirculating")}</span>
                  ) : (
                    <>
                      <span className="flex items-center gap-2">
                        <span className="tabular-nums font-semibold text-text">
                          {n(r.pending)} {r.symbol}
                        </span>
                        <span className="tabular-nums text-muted">· {formatPct(r.pendingPct, locale, 1)}</span>
                      </span>
                      <span className="mt-1.5 block h-1.5 w-full max-w-[220px] rounded-full bg-surface-2">
                        <span className="block h-1.5 rounded-full" style={{ width: `${Math.min(r.pendingPct, 100)}%`, background: r.color }} />
                      </span>
                      <span className="mt-1 block text-[11px] text-muted">
                        {r.source === "wallet" ? t("sourceWallet") : t("sourceCmc")}
                        {r.next ? ` · ${t("next", { date: formatDay(r.next.date, locale, "medium"), amount: n(r.next.median) })}` : ""}
                      </span>
                    </>
                  )}
                </td>
                <td className="px-3 py-3 text-right tabular-nums text-text">{r.pendingPct < 0.05 ? "—" : formatUsdCompact(r.pendingUsd, locale)}</td>
                <td className="px-3 py-3 text-right tabular-nums text-text">
                  {r.burned30 > 0 ? `${n(r.burned30)} ${r.symbol}` : <span className="text-muted">{t("noBurn")}</span>}
                </td>
                <td className="px-3 py-3 text-right tabular-nums text-text">{r.pendingPct < 0.05 ? "—" : years(r.yearsToOffset)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="mt-4 text-[12px] leading-relaxed text-muted">{t("note")}</p>
    </Panel>
  );
}
