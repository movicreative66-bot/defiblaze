import type { LucideIcon } from "lucide-react";
import type { ReactNode } from "react";
import type { FormatSpec } from "@/lib/format";
import type { Change } from "@/lib/schemas";
import { ChangeBadge } from "./ChangeBadge";
import { CountUp } from "./CountUp";
import { Gauge } from "./Gauge";

/** Icon tile colors: burn cards use violet/pink, market cards cyan/indigo/lime. */
export type CardAccent = "violet" | "magenta" | "pink" | "indigo" | "cyan" | "lime";

/** Theme variables (globals.css), so each token theme recolors the tiles. */
const ACCENTS: Record<CardAccent, string> = {
  violet: "var(--accent-violet)",
  magenta: "var(--accent-magenta)",
  pink: "var(--accent-pink)",
  indigo: "var(--accent-indigo)",
  cyan: "var(--accent-cyan)",
  lime: "var(--accent-lime)",
};

export interface StatCardProps {
  label: string;
  icon: LucideIcon;
  value: number;
  format: FormatSpec;
  unit?: string;
  /** Logo shown before the unit (token amounts). */
  unitLogo?: string;
  /** Burn cards get the gradient top line; market cards stay plain. */
  variant: "blaze" | "neutral";
  accent: CardAccent;
  lines?: ReactNode[];
  change?: { change: Change; periodLabel: string; naLabel: string };
  /** Optional ring gauge (0–100) shown next to the value. */
  gauge?: { id: string; pct: number };
  locale: string;
  footnote?: string;
}

export function StatCard({
  label,
  icon: Icon,
  value,
  format,
  unit,
  unitLogo,
  variant,
  accent,
  lines = [],
  change,
  gauge,
  locale,
  footnote,
}: StatCardProps) {
  const color = ACCENTS[accent];
  return (
    <article className={`panel ${variant === "blaze" ? "panel-blaze" : ""} flex min-w-0 flex-col p-4 sm:p-5`}>
      <div className="flex items-center gap-2.5">
        <span
          className="flex size-8 shrink-0 items-center justify-center rounded-[10px]"
          style={{ background: `color-mix(in srgb, ${color} 12%, transparent)`, color }}
        >
          <Icon className="size-4" aria-hidden="true" />
        </span>
        <h3 className="text-[12.5px] font-medium leading-tight text-muted sm:text-[13px]">{label}</h3>
      </div>

      <div className="mt-4 flex items-center justify-between gap-3">
        <p className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1">
          <CountUp value={value} format={format} className="num text-[24px] font-bold leading-none text-text sm:text-[30px]" />
          {unit ? (
            <span className="inline-flex items-center gap-1 text-xs font-medium text-muted sm:text-[13px]">
              {unitLogo ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={unitLogo} alt="" aria-hidden="true" width={16} height={16} className="size-4 rounded-full" />
              ) : null}
              {unit}
            </span>
          ) : null}
        </p>
        {gauge ? (
          <span className="hidden sm:block">
            <Gauge id={gauge.id} pct={gauge.pct} size={52} stroke={6} />
          </span>
        ) : null}
      </div>

      {lines.length > 0 ? (
        <div className="mt-2.5 space-y-0.5 text-[12px] leading-snug tabular-nums text-muted sm:text-[13px]">
          {lines.map((line, i) => (
            <p key={i}>{line}</p>
          ))}
        </div>
      ) : null}
      {change || footnote ? (
        <div className="mt-auto flex flex-wrap items-center gap-x-2 gap-y-1 pt-3.5 text-[12px] sm:text-xs">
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
