import { useEffect, useRef, type RefObject } from "react";
import * as echarts from "echarts/core";
import {
  ScatterChart,
  LineChart,
  BarChart,
  HeatmapChart,
  BoxplotChart,
} from "echarts/charts";
import {
  GridComponent,
  TooltipComponent,
  MarkLineComponent,
  MarkAreaComponent,
  VisualMapComponent,
  ToolboxComponent,
  BrushComponent,
  DataZoomComponent,
  AriaComponent,
} from "echarts/components";
import { CanvasRenderer } from "echarts/renderers";
import { useWorkspace, title, avg } from "./data";
echarts.use([
  ScatterChart,
  LineChart,
  BarChart,
  HeatmapChart,
  BoxplotChart,
  GridComponent,
  TooltipComponent,
  MarkLineComponent,
  MarkAreaComponent,
  VisualMapComponent,
  ToolboxComponent,
  BrushComponent,
  DataZoomComponent,
  AriaComponent,
  CanvasRenderer,
]);
export type Option = echarts.EChartsCoreOption;
export function Chart({
  option,
  label,
  height = 240,
  onPoint,
  onBrush,
  control,
}: {
  control?: RefObject<echarts.ECharts | null>;
  option: Option;
  label: string;
  height?: number;
  onPoint?: (value: unknown) => void;
  onBrush?: (ids: string[] | null) => void;
}) {
  const ref = useRef<HTMLDivElement>(null),
    instance = useRef<echarts.ECharts | null>(null),
    callbacks = useRef({ onPoint, onBrush });
  callbacks.current = { onPoint, onBrush };
  const { dark } = useWorkspace();
  useEffect(() => {
    if (!ref.current) return;
    const c = echarts.init(ref.current, undefined, { locale: "EN" });
    instance.current = c;
    if (control) control.current = c;
    c.on("click", (p: unknown) =>
      callbacks.current.onPoint?.((p as { value: unknown }).value),
    );
    c.on("brushSelected", (arg: unknown) => {
      const b = (
        arg as {
          batch: {
            areas: unknown[];
            selected: { seriesIndex: number; dataIndex: number[] }[];
          }[];
        }
      ).batch[0];
      if (!b) return;
      const series = c.getOption().series as { data: { value: unknown[] }[] }[];
      callbacks.current.onBrush?.(
        b.areas.length
          ? b.selected.flatMap((s) =>
              s.dataIndex.map((i) =>
                String(series[s.seriesIndex].data[i].value[2]),
              ),
            )
          : null,
      );
    });
    const ro = new ResizeObserver(() => c.resize());
    ro.observe(ref.current);
    return () => {
      ro.disconnect();
      c.dispose();
      instance.current = null;
      if (control) control.current = null;
    };
  }, []);
  useEffect(() => {
    const color = dark ? "#b8c6bf" : "#64716c",
      line = dark ? "#38463e" : "#e3e8e3";
    const axis = {
      axisLabel: { color, fontSize: 10, fontFamily: "IBM Plex Mono" },
      nameTextStyle: { color, fontSize: 11 },
      axisLine: { lineStyle: { color: line } },
      axisTick: { show: false },
      splitLine: { lineStyle: { color: line, type: "dashed" } },
    };
    instance.current?.setOption(
      {
        animationDuration: 180,
        animationDurationUpdate: 180,
        animation: !matchMedia("(prefers-reduced-motion: reduce)").matches,
        aria: { enabled: true },
        textStyle: { fontFamily: "Inter Variable, sans-serif", color },
        color: ["#39785f", "#6688a3", "#b98c47", "#ad6155"],
        tooltip: { trigger: "item", confine: true, renderMode: "richText" },
        grid: { left: 53, right: 18, top: 16, bottom: 38, containLabel: false },
        ...option,
        xAxis: { ...axis, ...(option.xAxis as object) },
        yAxis: { ...axis, ...(option.yAxis as object) },
      },
      { notMerge: !control },
    );
  }, [option, dark]);
  return (
    <div
      ref={ref}
      role="img"
      aria-label={label}
      className="chart"
      style={{ height }}
    />
  );
}
export function bars(
  labels: string[],
  values: number[],
  horizontal = false,
): Option {
  const cat = {
      type: "category",
      data: labels,
      axisLabel: { interval: 0, fontSize: 10, hideOverlap: true },
    },
    num = { type: "value", splitNumber: 4 };
  return {
    grid: { left: horizontal ? 100 : 45, right: 32, top: 10, bottom: 32 },
    xAxis: horizontal ? num : cat,
    yAxis: horizontal ? { ...cat, inverse: true } : num,
    series: [
      {
        type: "bar",
        data: values,
        barMaxWidth: 24,
        itemStyle: { color: "#66967f", borderRadius: 2 },
      },
    ],
  };
}
export function hist(values: number[], bins = 10) {
  const min = Math.min(...values),
    max = Math.max(...values),
    step = (max - min || 1) / bins;
  const counts = Array<number>(bins).fill(0);
  values.forEach(
    (x) => counts[Math.min(bins - 1, Math.floor((x - min) / step))]++,
  );
  return bars(
    counts.map((_, i) =>
      Math.abs(max) > 10000
        ? Math.round((min + i * step) / 1000) + "k"
        : String(Math.round((min + i * step) * 10) / 10),
    ),
    counts,
  );
}
export const line = (xy: number[][]): Option => ({
  xAxis: { type: "value" },
  yAxis: { type: "value", min: 0, max: 1 },
  series: [
    { type: "line", data: xy, showSymbol: false, areaStyle: { opacity: 0.08 } },
  ],
});
export function grouped<T>(
  rows: T[],
  key: (r: T) => string,
  value: (r: T) => number,
  rank = false,
) {
  const groups = new Map<string, number[]>();
  rows.forEach((r) => {
    const k = key(r);
    if (!groups.has(k)) groups.set(k, []);
    groups.get(k)!.push(value(r));
  });
  const result = Array.from(
    groups,
    ([k, vs]) => [title(k), +avg(vs).toFixed(2)] as const,
  );
  return rank
    ? result.sort((a, b) => b[1] - a[1])
    : result.sort((a, b) => a[0].localeCompare(b[0]));
}

export function incomeBands(values: number[]): Option {
  const edges = [0, 20000, 40000, 60000, 80000, 100000, 150000];
  const counts = Array<number>(edges.length + 1).fill(0);
  for (const value of values) {
    const bucket = edges.findIndex((edge) => value < edge);
    counts[bucket < 0 ? edges.length : bucket]++;
  }
  return bars(
    [
      "<0",
      "0–20k",
      "20–40k",
      "40–60k",
      "60–80k",
      "80–100k",
      "100–150k",
      "150k+",
    ],
    counts,
  );
}
