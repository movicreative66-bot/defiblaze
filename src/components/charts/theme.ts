/**
 * Shared chart styling. Blaze colors are reserved for burn data (SPEC §6);
 * protocol/market charts use the neutral metric palette.
 */
import type { ChartOption } from "./echarts-setup";

export const C = {
  text: "#F5F5F7",
  muted: "#9A9AA5",
  faint: "#5E5E69",
  grid: "rgba(255,255,255,0.05)",
  axis: "rgba(255,255,255,0.10)",
  surface: "#111115",
  surface2: "#17171C",
  price: "#C9C9D1",
  metricA: "#C8CCFF",
  metricB: "#6EE7D2",
  bars: "#3A3A48",
  blaze1: "#FF3D00",
  blaze2: "#FF8A00",
  blaze3: "#FFC400",
} as const;

export const BLAZE_LINE = {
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

export function verticalFade(color: string, from = 0.22, to = 0) {
  const rgb = hexToRgb(color);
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
  return {
    sans: s.getPropertyValue("--font-geist-sans").trim() || "system-ui, sans-serif",
    mono: s.getPropertyValue("--font-geist-mono").trim() || "ui-monospace, monospace",
  };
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
    axisPointer: { type: "shadow" as const, shadowStyle: { color: "rgba(255,255,255,0.04)" } },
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
    inactiveColor: "#3A3A44",
    pageIconColor: C.muted,
    pageIconInactiveColor: "#3A3A44",
    pageTextStyle: { color: C.muted },
  };
}

export function tooltipBase(formatter: (params: unknown) => string) {
  return {
    trigger: "axis" as const,
    confine: true,
    backgroundColor: "rgba(23,23,28,0.96)",
    borderColor: "rgba(255,255,255,0.08)",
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
