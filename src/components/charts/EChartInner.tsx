"use client";

import ReactEChartsCore from "echarts-for-react/lib/core";
import { echarts, type ChartOption } from "./echarts-setup";

export interface EChartInnerProps {
  option: ChartOption;
  onLegendChange?: (selected: Record<string, boolean>) => void;
}

export default function EChartInner({ option, onLegendChange }: EChartInnerProps) {
  return (
    <ReactEChartsCore
      echarts={echarts}
      option={option}
      notMerge
      lazyUpdate
      style={{ height: "100%", width: "100%" }}
      opts={{ renderer: "canvas" }}
      onEvents={
        onLegendChange
          ? {
              legendselectchanged: (e: { selected: Record<string, boolean> }) => onLegendChange(e.selected),
            }
          : undefined
      }
    />
  );
}
