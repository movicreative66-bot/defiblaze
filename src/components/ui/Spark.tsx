/**
 * Small sparkline drawn in on load. `zero` scales from 0 to the max (burn amounts); `range` scales
 * from the min to the max (prices), so small moves are still visible.
 */
export function Spark({
  values,
  color,
  delay,
  scale = "zero",
  height = 40,
}: {
  values: number[];
  color: string;
  delay: number;
  scale?: "zero" | "range";
  height?: number;
}) {
  const max = Math.max(...values, 0);
  const min = scale === "range" ? Math.min(...values) : 0;
  if (values.length < 2 || max <= 0 || max === min) return <div style={{ height }} aria-hidden="true" />;
  const w = 120;
  const h = height;
  const pts = values.map((v, i) => [(i / (values.length - 1)) * w, h - 3 - ((v - min) / (max - min)) * (h - 6)] as const);
  const line = pts.map(([x, y], i) => `${i ? "L" : "M"}${x.toFixed(1)},${y.toFixed(1)}`).join(" ");
  const id = `spark-${color.replace(/[^a-z0-9]/gi, "")}-${delay}`;
  return (
    <svg viewBox={`0 0 ${w} ${h}`} className="w-full" style={{ height }} preserveAspectRatio="none" aria-hidden="true">
      <defs>
        <linearGradient id={id} x1="0" x2="0" y1="0" y2="1">
          <stop offset="0%" stopColor={color} stopOpacity="0.35" />
          <stop offset="100%" stopColor={color} stopOpacity="0" />
        </linearGradient>
      </defs>
      <path d={`${line} L${w},${h} L0,${h} Z`} fill={`url(#${id})`} />
      <path
        d={line}
        fill="none"
        stroke={color}
        strokeWidth="1.6"
        strokeLinejoin="round"
        strokeLinecap="round"
        pathLength={1}
        vectorEffect="non-scaling-stroke"
        className="spark-line"
        style={{ ["--d" as string]: `${delay + 250}ms` }}
      />
    </svg>
  );
}
