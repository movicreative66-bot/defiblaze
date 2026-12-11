import { getTranslations } from "next-intl/server";
import type { AppLocale } from "@/i18n/routing";
import { formatPct } from "@/lib/format";
import type { GasMeterData } from "@/lib/series";
import { Panel } from "../ui/Panel";

const LEVEL_COLORS: Record<GasMeterData["level"], string> = {
  veryCheap: "#34d399",
  cheap: "#a3e635",
  normal: "#facc15",
  expensive: "#fb923c",
  veryExpensive: "#f43f5e",
};

const gwei = (v: number, locale: string) =>
  v > 0 && v < 0.001
    ? `< ${new Intl.NumberFormat(locale).format(0.001)}`
    : new Intl.NumberFormat(locale, { maximumSignificantDigits: v < 1 ? 2 : 3 }).format(v);
const usd = (v: number, locale: string) =>
  new Intl.NumberFormat(locale, { style: "currency", currency: "USD", maximumFractionDigits: v < 1 ? 3 : 2 }).format(v);

/**
 * Network fee thermometer: the base fee at the last update, placed against the distribution of
 * the last (up to) 30 measured days' blocks. The site is static, so it shows the last update.
 */
export async function GasMeter({ data, locale }: { data: GasMeterData; locale: AppLocale }) {
  const t = await getTranslations("gasMeter");
  const color = LEVEL_COLORS[data.level];
  const when = new Intl.DateTimeFormat(locale, { dateStyle: "medium", timeStyle: "short", timeZone: "UTC" }).format(new Date(data.time));
  const pos = Math.max(2, Math.min(98, data.percentile));

  return (
    <Panel id="gas-meter" title={t("title")} subtitle={t("subtitle")}>
      <div className="grid gap-6 lg:grid-cols-[1.4fr_1fr] lg:items-center">
        <div>
          <div className="flex items-baseline gap-3">
            <span className="text-[30px] font-semibold tabular-nums text-text">{gwei(data.baseFeeGwei + data.tipGwei, locale)}</span>
            <span className="text-[13px] text-muted">gwei</span>
            <span className="rounded-full px-2.5 py-1 text-[12px] font-semibold" style={{ color, background: `color-mix(in srgb, ${color} 16%, transparent)` }}>
              {t(`level.${data.level}`)}
            </span>
          </div>
          <p className="mt-1 text-[12px] text-muted tabular-nums">
            {t("parts", { base: gwei(data.baseFeeGwei, locale), tip: gwei(data.tipGwei, locale) })}
          </p>

          {/* Thermometer: cheap (left) → expensive (right). */}
          <div className="relative mt-5" role="img" aria-label={t("aria", { level: t(`level.${data.level}`), pct: formatPct(data.percentile, locale, 0) })}>
            <div
              className="h-3 rounded-full"
              style={{ background: `linear-gradient(90deg, ${LEVEL_COLORS.veryCheap}, ${LEVEL_COLORS.cheap} 30%, ${LEVEL_COLORS.normal} 50%, ${LEVEL_COLORS.expensive} 70%, ${LEVEL_COLORS.veryExpensive})` }}
            />
            <div
              className="absolute -top-1.5 h-6 w-1.5 -translate-x-1/2 rounded-full border-2 border-bg bg-text shadow"
              style={{ left: `${pos}%` }}
            />
            <div className="mt-2 flex justify-between text-[11px] text-muted">
              <span>{t("level.veryCheap")}</span>
              <span>{t("level.normal")}</span>
              <span>{t("level.veryExpensive")}</span>
            </div>
          </div>
          <p className="mt-3 text-[12px] leading-relaxed text-muted">
            {t("reference", {
              days: data.referenceDays,
              p10: gwei(data.p10, locale),
              p50: gwei(data.p50, locale),
              p90: gwei(data.p90, locale),
            })}
          </p>
        </div>

        <div className="grid grid-cols-2 gap-3">
          <div className="rounded-xl border border-border bg-surface-2/60 p-3">
            <p className="text-[12px] text-muted">{t("transfer")}</p>
            <p className="mt-1 text-[20px] font-semibold tabular-nums text-text">{data.transferUsd !== null ? usd(data.transferUsd, locale) : "—"}</p>
            <p className="text-[11px] text-muted/80">{t("transferGas")}</p>
          </div>
          <div className="rounded-xl border border-border bg-surface-2/60 p-3">
            <p className="text-[12px] text-muted">{t("swap")}</p>
            <p className="mt-1 text-[20px] font-semibold tabular-nums text-text">{data.swapUsd !== null ? usd(data.swapUsd, locale) : "—"}</p>
            <p className="text-[11px] text-muted/80">{t("swapGas")}</p>
          </div>
          <p className="col-span-2 text-[11px] leading-relaxed text-muted/80">{t("asOf", { block: data.block.toLocaleString(locale), when })}</p>
        </div>
      </div>
    </Panel>
  );
}
