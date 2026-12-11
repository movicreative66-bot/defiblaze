/**
 * Locale-aware number/date formatting (SPEC §4, §9).
 * Compact numbers use financial suffixes (K, M, B, T) in every locale, with the locale's
 * decimal separator: en `$1.40B` · es `$1,40B`. Full numbers always group thousands
 * (es `1.234,5` · en `1,234.5`).
 */

const SUFFIXES = [
  { value: 1e12, suffix: "T" },
  { value: 1e9, suffix: "B" },
  { value: 1e6, suffix: "M" },
  { value: 1e3, suffix: "K" },
] as const;

const nfCache = new Map<string, Intl.NumberFormat>();

function nf(locale: string, min: number, max: number): Intl.NumberFormat {
  const key = `${locale}|${min}|${max}`;
  let f = nfCache.get(key);
  if (!f) {
    f = new Intl.NumberFormat(locale, {
      minimumFractionDigits: min,
      maximumFractionDigits: max,
      useGrouping: "always",
    });
    nfCache.set(key, f);
  }
  return f;
}

/** Decimals that keep ~4 significant digits: 1.40, 15.77, 218.4. */
function compactDecimals(n: number): number {
  const abs = Math.abs(n);
  if (abs >= 100) return 1;
  return 2;
}

export function formatNumber(value: number, locale: string, maxFractionDigits = 0, minFractionDigits = 0): string {
  return nf(locale, minFractionDigits, maxFractionDigits).format(value);
}

export function formatCompact(value: number, locale: string): string {
  const abs = Math.abs(value);
  for (let i = 0; i < SUFFIXES.length; i++) {
    const { value: base, suffix } = SUFFIXES[i];
    if (abs >= base) {
      const n = value / base;
      const decimals = compactDecimals(n);
      // 999.96K would round to "1,000.0K": promote to the next suffix instead.
      if (i > 0 && Math.abs(Number(n.toFixed(decimals))) >= 1000) {
        const up = SUFFIXES[i - 1];
        const m = value / up.value;
        return nf(locale, 2, 2).format(m) + up.suffix;
      }
      return nf(locale, decimals, decimals).format(n) + suffix;
    }
  }
  if (abs === 0) return "0";
  if (abs < 1) return nf(locale, 2, 4).format(value);
  if (abs < 100) return nf(locale, 0, 2).format(value);
  return nf(locale, 0, 1).format(value);
}

/** Short axis labels: trailing zeros dropped (80K, 2.5M, $1.2B). */
export function formatAxis(value: number, locale: string): string {
  const abs = Math.abs(value);
  for (const { value: base, suffix } of SUFFIXES) {
    if (abs >= base) {
      const n = value / base;
      return nf(locale, 0, Math.abs(n) < 10 ? 1 : 0).format(n) + suffix;
    }
  }
  // Sub-dollar prices (e.g. PUMP at $0.0024) keep two significant digits instead of rounding to 0.
  if (abs > 0 && abs < 1) return new Intl.NumberFormat(locale, { maximumSignificantDigits: 2 }).format(value);
  return nf(locale, 0, abs < 10 ? 1 : 0).format(value);
}

export function formatUsdCompact(value: number, locale: string): string {
  const sign = value < 0 ? "-" : "";
  return `${sign}$${formatCompact(Math.abs(value), locale)}`;
}

export function formatUsd(value: number, locale: string, digits = 2): string {
  const sign = value < 0 ? "-" : "";
  return `${sign}$${formatNumber(Math.abs(value), locale, digits, digits)}`;
}

export function formatPct(value: number, locale: string, digits = 1, signed = false): string {
  const sign = signed && value > 0 ? "+" : value < 0 ? "−" : "";
  return `${sign}${formatNumber(Math.abs(value), locale, digits, digits)}%`;
}

export type FormatSpec =
  | { kind: "compact"; suffix?: string }
  | { kind: "usdCompact" }
  | { kind: "usd"; digits?: number }
  | { kind: "pct"; digits?: number; signed?: boolean };

/** Serializable formatter description, so Server Components can tell Client Components how to format. */
export function formatValue(value: number, locale: string, spec: FormatSpec): string {
  switch (spec.kind) {
    case "compact":
      return formatCompact(value, locale) + (spec.suffix ? ` ${spec.suffix}` : "");
    case "usdCompact":
      return formatUsdCompact(value, locale);
    case "usd":
      return formatUsd(value, locale, spec.digits ?? 2);
    case "pct":
      return formatPct(value, locale, spec.digits ?? 1, spec.signed ?? false);
  }
}

export function formatDay(
  day: string,
  locale: string,
  style: "short" | "medium" | "long" | "month" = "medium",
): string {
  const date = new Date(`${day.length === 7 ? `${day}-01` : day}T00:00:00Z`);
  const options: Intl.DateTimeFormatOptions =
    style === "short"
      ? { day: "numeric", month: "short", timeZone: "UTC" }
      : style === "month"
        ? { month: "short", year: "numeric", timeZone: "UTC" }
        : style === "long"
          ? { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" }
          : { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" };
  return new Intl.DateTimeFormat(locale, options).format(date);
}

export function formatDateTimeUtc(iso: string, locale: string): string {
  return new Intl.DateTimeFormat(locale, {
    day: "numeric",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
    timeZone: "UTC",
  }).format(new Date(iso));
}

/** "hace 2 horas" / "2 hours ago". */
export function formatRelative(iso: string, now: Date, locale: string): string {
  const rtf = new Intl.RelativeTimeFormat(locale, { numeric: "auto" });
  const diffSec = Math.round((new Date(iso).getTime() - now.getTime()) / 1000);
  const abs = Math.abs(diffSec);
  if (abs < 60) return rtf.format(Math.round(diffSec), "second");
  if (abs < 3600) return rtf.format(Math.round(diffSec / 60), "minute");
  if (abs < 86400) return rtf.format(Math.round(diffSec / 3600), "hour");
  return rtf.format(Math.round(diffSec / 86400), "day");
}
