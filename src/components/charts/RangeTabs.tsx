"use client";

import { useTranslations } from "next-intl";
import { useRef } from "react";
import type { RangeKey } from "./ranges";

/** Segmented range selector, exposed as a radio group (arrow keys move the selection). */
export function RangeTabs({
  options,
  value,
  onChange,
  chartLabel,
}: {
  options: RangeKey[];
  value: RangeKey;
  onChange: (r: RangeKey) => void;
  chartLabel: string;
}) {
  const t = useTranslations("ranges");
  const refs = useRef<(HTMLButtonElement | null)[]>([]);

  const move = (i: number) => {
    const next = (i + options.length) % options.length;
    onChange(options[next]);
    refs.current[next]?.focus();
  };

  return (
    <div
      role="radiogroup"
      aria-label={t("label", { chart: chartLabel })}
      className="inline-flex shrink-0 rounded-lg border border-border bg-bg/60 p-0.5"
    >
      {options.map((key, i) => {
        const active = key === value;
        return (
          <button
            key={key}
            ref={(el) => {
              refs.current[i] = el;
            }}
            type="button"
            role="radio"
            aria-checked={active}
            aria-label={t(`aria.${key}`)}
            tabIndex={active ? 0 : -1}
            onClick={() => onChange(key)}
            onKeyDown={(e) => {
              if (e.key === "ArrowRight" || e.key === "ArrowDown") {
                e.preventDefault();
                move(i + 1);
              } else if (e.key === "ArrowLeft" || e.key === "ArrowUp") {
                e.preventDefault();
                move(i - 1);
              }
            }}
            className={`num rounded-md px-2.5 py-1 text-xs transition-colors ${
              active ? "bg-surface-2 text-text shadow-[inset_0_0_0_1px_rgba(255,255,255,0.08)]" : "text-muted hover:text-text"
            }`}
          >
            {t(key)}
          </button>
        );
      })}
    </div>
  );
}
