"use client";

import dynamic from "next/dynamic";
import type { ChartOption } from "./echarts-setup";

// ECharts only runs in the browser; while its chunk loads, a skeleton keeps the reserved height.
const EChartInner = dynamic(() => import("./EChartInner"), {
  ssr: false,
  loading: () => <div className="skeleton h-full w-full" aria-hidden="true" />,
});

export function EChart({
  option,
  className = "h-[300px]",
  ariaLabel,
  onLegendChange,
}: {
  option: ChartOption;
  className?: string;
  ariaLabel: string;
  onLegendChange?: (selected: Record<string, boolean>) => void;
}) {
  return (
    <div className={`relative w-full ${className}`} role="img" aria-label={ariaLabel}>
      <EChartInner option={option} onLegendChange={onLegendChange} />
    </div>
  );
}

export function ChartEmpty({ message, className = "h-[300px]" }: { message: string; className?: string }) {
  return (
    <div
      className={`flex w-full items-center justify-center rounded-xl border border-dashed border-border text-sm text-muted ${className}`}
    >
      {message}
    </div>
  );
}
