import { ArrowRight } from "lucide-react";
import { getTranslations } from "next-intl/server";
import type { AppLocale } from "@/i18n/routing";
import { localePath } from "@/lib/site";
import type { CompareRow } from "@/lib/supply-compare";
import { CompareBars } from "../compare/CompareBars";

/**
 * SOL vs ETH vs CAKE inside each one's main box: yearly supply change at the last 30 days' pace,
 * with a link to the full comparison page.
 */
export async function SupplyCompare({ rows, current, locale }: { rows: CompareRow[]; current: string; locale: AppLocale }) {
  const t = await getTranslations("supplyCompare");
  if (rows.length < 2) return null;

  return (
    <div className="mt-6 rounded-2xl border border-border bg-surface-2/40 p-4 sm:p-5">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h3 className="text-[14px] font-semibold text-text">{t("title")}</h3>
        <p className="text-[12px] text-muted">{t("subtitle")}</p>
      </div>
      <CompareBars rows={rows} current={current} />
      <div className="mt-3 flex flex-wrap items-end justify-between gap-3">
        <p className="max-w-[760px] text-[11px] leading-relaxed text-muted/80">{t("note")}</p>
        <a href={localePath(locale, "compare")} className="inline-flex items-center gap-1 text-[13px] font-medium text-blaze-2 hover:text-text">
          {t("seeAll")}
          <ArrowRight className="size-4" aria-hidden="true" />
        </a>
      </div>
    </div>
  );
}
