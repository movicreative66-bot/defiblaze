import { getTranslations } from "next-intl/server";
import type { AppLocale } from "@/i18n/routing";
import { formatCompact, formatDay, formatPct } from "@/lib/format";
import type { BnbState } from "@/lib/schemas";
import { Panel } from "../ui/Panel";

/**
 * Road to the Auto-Burn goal: total supply between the initial supply and the target, the
 * Auto-Burns found on-chain and how many more quarters the recent pace would take (estimate).
 */
export async function SupplyTarget({
  state,
  initialSupply,
  targetSupply,
  symbol,
  locale,
}: {
  state: BnbState;
  initialSupply: number;
  targetSupply: number;
  symbol: string;
  locale: AppLocale;
}) {
  const t = await getTranslations("supplyTarget");
  if (state.totalSupply === null) return null;
  const supply = state.totalSupply;
  const burned = initialSupply - supply;
  const goal = initialSupply - targetSupply;
  const progress = Math.max(0, Math.min(100, (burned / goal) * 100));
  const remaining = Math.max(0, supply - targetSupply);
  const recent = state.autoBurns.slice(-4);
  const avg = recent.length ? recent.reduce((s, a) => s + a.amount, 0) / recent.length : null;
  const quarters = avg ? Math.ceil(remaining / avg) : null;
  const max = Math.max(...state.autoBurns.map((a) => a.amount), 1);
  const c = (v: number) => formatCompact(v, locale);

  return (
    <Panel id="supply-target" title={t("title")} subtitle={t("subtitle", { target: c(targetSupply), symbol })}>
      <div className="grid gap-6 lg:grid-cols-[1.3fr_1fr]">
        <div>
          <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
            <span className="text-[30px] font-semibold tabular-nums text-text">{formatPct(progress, locale, 1)}</span>
            <span className="text-[13px] text-muted">{t("ofTheWay")}</span>
          </div>
          <div
            className="relative mt-4 h-3 overflow-hidden rounded-full bg-[var(--gauge-track)]"
            role="img"
            aria-label={t("aria", { pct: formatPct(progress, locale, 1) })}
          >
            <div className="h-full rounded-full" style={{ width: `${progress}%`, background: "var(--blaze-gradient)" }} />
          </div>
          <div className="mt-2 flex justify-between text-[11px] text-muted tabular-nums">
            <span>{t("start", { value: c(initialSupply) })}</span>
            <span>{t("goal", { value: c(targetSupply) })}</span>
          </div>

          <dl className="mt-5 grid grid-cols-3 gap-3">
            {[
              [t("supplyNow"), c(supply)],
              [t("burned"), c(burned)],
              [t("remaining"), c(remaining)],
            ].map(([label, value]) => (
              <div key={label} className="rounded-xl border border-border bg-surface-2/60 p-3">
                <dt className="text-[12px] text-muted">{label}</dt>
                <dd className="mt-1 text-[18px] font-semibold tabular-nums text-text">
                  {value} <span className="text-[11px] font-normal text-muted">{symbol}</span>
                </dd>
              </div>
            ))}
          </dl>
          {avg && quarters !== null ? (
            <p className="mt-4 text-[13px] leading-relaxed text-text">
              {t("pace", { avg: c(avg), quarters, years: new Intl.NumberFormat(locale, { maximumFractionDigits: 1 }).format(quarters / 4), symbol, count: recent.length })}
            </p>
          ) : null}
          <p className="mt-2 text-[11px] leading-relaxed text-muted/80">{t("note")}</p>
        </div>

        <div>
          <p className="text-[12px] font-medium text-muted">{t("autoBurns")}</p>
          {state.autoBurns.length === 0 ? (
            <p className="mt-2 text-[12px] text-muted">{t("noAutoBurns")}</p>
          ) : (
            <ul className="mt-3 space-y-2.5">
              {[...state.autoBurns].reverse().map((a) => (
                <li key={a.date} className="grid grid-cols-[88px_1fr_auto] items-center gap-3 text-[12px]">
                  <span className="text-muted tabular-nums">{formatDay(a.date, locale)}</span>
                  <span className="h-2 overflow-hidden rounded-full bg-[var(--gauge-track)]">
                    <span className="block h-full rounded-full" style={{ width: `${(a.amount / max) * 100}%`, background: "var(--blaze-gradient)" }} />
                  </span>
                  <span className="tabular-nums text-text">
                    {a.txHash ? (
                      <a href={`https://bscscan.com/tx/${a.txHash}`} target="_blank" rel="noopener noreferrer" className="underline decoration-border-strong underline-offset-2 hover:text-text">
                        {c(a.amount)}
                      </a>
                    ) : (
                      c(a.amount)
                    )}{" "}
                    <span className="text-muted">{symbol}</span>
                  </span>
                </li>
              ))}
            </ul>
          )}
          <p className="mt-3 text-[11px] text-muted/80">{t("measuredSince", { date: formatDay(state.measuredFrom, locale) })}</p>
        </div>
      </div>
    </Panel>
  );
}
