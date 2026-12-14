"use client";

import { useLocale } from "next-intl";
import { useEffect, useRef } from "react";
import { formatValue, type FormatSpec } from "@/lib/format";

const DURATION_MS = 600;

/**
 * Renders the final value on the server (no layout shift, works without JS), then counts up
 * from 0 on load (≤ 600 ms). Skipped when the user prefers reduced motion.
 */
export function CountUp({
  value,
  format,
  className,
  durationMs = DURATION_MS,
}: {
  value: number;
  format: FormatSpec;
  className?: string;
  durationMs?: number;
}) {
  const locale = useLocale();
  const ref = useRef<HTMLSpanElement>(null);
  const formatKey = JSON.stringify(format);

  useEffect(() => {
    const el = ref.current;
    if (!el || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const spec = JSON.parse(formatKey) as FormatSpec;
    const final = formatValue(value, locale, spec);
    const t0 = performance.now();
    let raf = 0;
    const step = (now: number) => {
      const p = Math.min(1, (now - t0) / durationMs);
      const eased = 1 - Math.pow(1 - p, 3);
      el.textContent = p < 1 ? formatValue(value * eased, locale, spec) : final;
      if (p < 1) raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
    return () => {
      cancelAnimationFrame(raf);
      el.textContent = final;
    };
  }, [value, locale, formatKey, durationMs]);

  return (
    <span ref={ref} className={className}>
      {formatValue(value, locale, format)}
    </span>
  );
}
