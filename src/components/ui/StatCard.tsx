import type { LucideIcon } from "lucide-react";
import type { ReactNode } from "react";
import type { FormatSpec } from "@/lib/format";
import type { Change } from "@/lib/schemas";
import { ChangeBadge } from "./ChangeBadge";
import { CountUp } from "./CountUp";

export interface StatCardProps {
  label: string;
  icon: LucideIcon;
  value: number;
  format: FormatSpec;
  unit?: string;
  /** Burn cards use the blaze accent; market cards stay neutral (SPEC §5). */
  variant: "blaze" | "neutral";
  lines?: ReactNode[];
  change?: { change: Change; periodLabel: string; naLabel: string };
  locale: string;
  footnote?: string;
}

export function StatCard({ label, icon: Icon, value, format, unit, variant, lines = [], change, locale, footnote }: StatCardProps) {
  const blaze = variant === "blaze";
  return (
    <article className={`panel ${blaze ? "panel-blaze" : ""} flex min-w-0 flex-col p-3.5 sm:p-5`}>
      <div className="flex items-start justify-between gap-2">
        <h3 className="text-[12px] leading-tight text-muted sm:text-[13px]">{label}</h3>
        <Icon className={`size-4 shrink-0 ${blaze ? "text-blaze-2" : "text-muted"}`} aria-hidden="true" />
      </div>
      <p className="mt-2.5 flex flex-wrap items-baseline gap-x-1.5 sm:mt-3">
        <CountUp
          value={value}
          format={format}
          className={`num text-[22px] font-semibold leading-none sm:text-[28px] ${blaze ? "text-blaze" : "text-text"}`}
        />
        {unit ? <span className="text-xs text-muted sm:text-sm">{unit}</span> : null}
      </p>
      {lines.length > 0 ? (
        <div className="mt-2 space-y-0.5 text-[11.5px] leading-snug tabular-nums text-muted sm:text-[13px]">
          {lines.map((line, i) => (
            <p key={i}>{line}</p>
          ))}
        </div>
      ) : null}
      {change || footnote ? (
        <div className="mt-auto flex flex-wrap items-center gap-x-2 gap-y-1 pt-3 text-[11.5px] sm:text-xs">
          {change ? (
            <>
              <ChangeBadge change={change.change} locale={locale} naLabel={change.naLabel} />
              <span className="text-muted">{change.change.pct === null ? null : change.periodLabel}</span>
            </>
          ) : null}
          {footnote ? <span className="text-muted">{footnote}</span> : null}
        </div>
      ) : null}
    </article>
  );
}
