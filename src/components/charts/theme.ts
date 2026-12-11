/**
 * Shared chart styling. Blaze colors are reserved for burn data (SPEC §6);
 * protocol/market charts use the neutral metric palette.
 */
import type { ChartOption } from "./echarts-setup";

/**
 * Theme colors, read from the CSS variables of the active page theme (globals.css), so a token
 * page with its own theme recolors its charts too. Values are read on every access: charts build
 * their options on the client, after the page (and its theme) is in the document.
 */
const FALLBACK = {
  text: "#F4F1FF",
  muted: "#A39CC0",
  faint: "#655D84",
  grid: "rgba(196,181,253,0.07)",
  axis: "rgba(196,181,253,0.14)",
  pointer: "rgba(196,181,253,0.06)",
  surface: "#171129",
  surface2: "#201838",
  price: "#E9E4FF",
  metricA: "#7C8CFF",
  metricB: "#2EE6F0",
  bars: "#3B2F5E",
  barsHover: "#4F426F",
  volume: "#6B5F92",
  inactive: "#4A4068",
  tooltipBg: "rgba(32,24,56,0.97)",
  tooltipBorder: "rgba(196,181,253,0.16)",
  coverage: "rgb(110,231,210)",
  blaze1: "#7C3AED",
  blaze2: "#C04CF0",
  blaze3: "#FF6FB5",
  contrast: "#FF6FB5",
};
type ColorKey = keyof typeof FALLBACK;

const VARS: Record<ColorKey, string> = {
  text: "--color-text",
  muted: "--color-muted",
  faint: "--chart-faint",
  grid: "--chart-grid",
  axis: "--chart-axis",
  pointer: "--chart-pointer",
  surface: "--color-surface",
  surface2: "--color-surface-2",
  price: "--chart-price",
  metricA: "--chart-metric-a",
  metricB: "--chart-metric-b",
  bars: "--chart-bars",
  barsHover: "--chart-bars-hover",
  volume: "--chart-volume",
  inactive: "--chart-inactive",
  tooltipBg: "--chart-tooltip-bg",
  tooltipBorder: "--chart-tooltip-border",
  coverage: "--chart-coverage",
  blaze1: "--color-blaze-1",
  blaze2: "--color-blaze-2",
  blaze3: "--color-blaze-3",
  // Second data color, chosen to stand apart from the theme hue (estimates, projections).
  contrast: "--chart-contrast",
};

function cssColor(key: ColorKey): string {
  if (typeof window === "undefined") return FALLBACK[key];
  const raw = getComputedStyle(document.documentElement).getPropertyValue(VARS[key]).trim();
  if (!raw) return FALLBACK[key];
  // ECharts only parses the comma syntax: "rgb(1 2 3 / 0.5)" → "rgba(1,2,3,0.5)".
  const m = raw.match(/^rgba?\(\s*(\d+)\s+(\d+)\s+(\d+)\s*(?:\/\s*([\d.]+%?))?\s*\)$/);
  if (!m) return raw;
  const a = m[4] === undefined ? 1 : m[4].endsWith("%") ? Number(m[4].slice(0, -1)) / 100 : Number(m[4]);
  return `rgba(${m[1]},${m[2]},${m[3]},${a})`;
}

/** A theme color that only some themes set (null when the active theme leaves it out). */
export function optionalColor(cssVar: string): string | null {
  if (typeof window === "undefined") return null;
  return getComputedStyle(document.documentElement).getPropertyValue(cssVar).trim() || null;
}

export const C = Object.defineProperties({} as Record<ColorKey, string>, Object.fromEntries(
  (Object.keys(FALLBACK) as ColorKey[]).map((k) => [k, { get: () => cssColor(k), enumerable: true }]),
)) as Readonly<Record<ColorKey, string>>;

/** Burn line gradient (violet → pink, or the token theme's equivalent). */
export function blazeLine() {
  return {
    type: "linear" as const,
    x: 0,
    y: 0,
    x2: 1,
    y2: 0,
    colorStops: [
      { offset: 0, color: C.blaze1 },
      { offset: 0.55, color: C.blaze2 },
      { offset: 1, color: C.blaze3 },
    ],
  };
}

/** `color` (hex, rgb() or rgba()) with the given alpha. */
export function withAlpha(color: string, alpha: number): string {
  const m = color.match(/rgba?\(\s*(\d+)[\s,]+(\d+)[\s,]+(\d+)/);
  return `rgba(${m ? `${m[1]},${m[2]},${m[3]}` : hexToRgb(color)},${alpha})`;
}

export function verticalFade(color: string, from = 0.22, to = 0) {
  const rgb = withAlpha(color, 1).slice(5, -3);
  return {
    type: "linear" as const,
    x: 0,
    y: 0,
    x2: 0,
    y2: 1,
    colorStops: [
      { offset: 0, color: `rgba(${rgb},${from})` },
      { offset: 1, color: `rgba(${rgb},${to})` },
    ],
  };
}

function hexToRgb(hex: string): string {
  const h = hex.replace("#", "");
  const n = parseInt(h.length === 3 ? h.replace(/./g, (c) => c + c) : h, 16);
  return `${(n >> 16) & 255},${(n >> 8) & 255},${n & 255}`;
}

/** Font families registered by next/font (read from the CSS variables on <html>). */
export function chartFonts(): { sans: string; mono: string } {
  if (typeof window === "undefined") return { sans: "sans-serif", mono: "monospace" };
  const s = getComputedStyle(document.documentElement);
  const app = s.getPropertyValue("--font-app").trim() || "system-ui, sans-serif";
  return { sans: app, mono: app };
}

type AxisLabelFormatter = (value: string | number) => string;

export function baseOption(): Pick<ChartOption, "backgroundColor" | "textStyle" | "animationDuration" | "animationDurationUpdate" | "animationEasing"> {
  const reduced =
    typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  return {
    backgroundColor: "transparent",
    textStyle: { fontFamily: chartFonts().sans, color: C.muted },
    animationDuration: reduced ? 0 : 450,
    animationDurationUpdate: reduced ? 0 : 300,
    animationEasing: "cubicOut",
  };
}

export function categoryXAxis(dates: string[], formatter: AxisLabelFormatter) {
  return {
    type: "category" as const,
    data: dates,
    boundaryGap: true,
    axisLine: { lineStyle: { color: C.axis } },
    axisTick: { show: false },
    axisLabel: {
      color: C.muted,
      fontSize: 11,
      fontFamily: chartFonts().mono,
      hideOverlap: true,
      formatter,
    },
    axisPointer: { type: "shadow" as const, shadowStyle: { color: C.pointer } },
  };
}

export function valueYAxis(formatter: (v: number) => string, opts: { position?: "left" | "right"; max?: number | "dataMax"; showSplit?: boolean } = {}) {
  return {
    type: "value" as const,
    position: opts.position ?? "left",
    max: opts.max,
    splitNumber: 4,
    axisLine: { show: false },
    axisTick: { show: false },
    splitLine: { show: opts.showSplit ?? true, lineStyle: { color: C.grid } },
    axisLabel: { color: C.muted, fontSize: 11, fontFamily: chartFonts().mono, formatter },
  };
}

export function gridBase(legendAtBottom = true) {
  return { left: 4, right: 4, top: 16, bottom: legendAtBottom ? 36 : 8 };
}

export function legendBase(names: string[], selected: Record<string, boolean>) {
  return {
    type: "scroll" as const,
    bottom: 0,
    left: 0,
    data: names,
    selected,
    icon: "roundRect",
    itemWidth: 10,
    itemHeight: 10,
    itemGap: 14,
    textStyle: { color: C.muted, fontSize: 12 },
    inactiveColor: C.inactive,
    pageIconColor: C.muted,
    pageIconInactiveColor: C.inactive,
    pageTextStyle: { color: C.muted },
  };
}

export function tooltipBase(formatter: (params: unknown) => string) {
  return {
    trigger: "axis" as const,
    confine: true,
    backgroundColor: C.tooltipBg,
    borderColor: C.tooltipBorder,
    borderWidth: 1,
    padding: [10, 12],
    textStyle: { color: C.text },
    extraCssText: "border-radius:12px;box-shadow:0 12px 32px -8px rgba(0,0,0,.6);",
    formatter,
  };
}

/** dataIndex of the first entry of an axis-tooltip params array. */
export function tooltipIndex(params: unknown): number {
  const list = Array.isArray(params) ? params : [params];
  const first = list[0] as { dataIndex?: number } | undefined;
  return first?.dataIndex ?? 0;
}

const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]!);

export interface TooltipRow {
  name: string;
  color: string;
  value: string;
  line?: boolean;
}

export function tooltipHtml(title: string, rows: TooltipRow[], total?: { label: string; value: string }, note?: string): string {
  const body = rows
    .map(
      (r) =>
        `<div class="db-tt-r"><span class="db-tt-n"><i class="db-tt-d${r.line ? " db-tt-l" : ""}" style="background:${r.color}"></i>${esc(r.name)}</span><span class="db-tt-v">${esc(r.value)}</span></div>`,
    )
    .join("");
  const totalRow = total
    ? `<div class="db-tt-r db-tt-t"><span class="db-tt-n">${esc(total.label)}</span><span class="db-tt-v">${esc(total.value)}</span></div>`
    : "";
  const noteRow = note ? `<div class="db-tt-note">${esc(note)}</div>` : "";
  return `<div class="db-tt"><div class="db-tt-h">${esc(title)}</div>${body}${totalRow}${noteRow}</div>`;
}
