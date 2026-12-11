/** Small ring gauge (0–100%) with a neon gradient stroke. Decorative: the value is also printed as text. */
export function Gauge({ pct, id, size = 64, stroke = 7 }: { pct: number; id: string; size?: number; stroke?: number }) {
  const r = (size - stroke) / 2;
  const c = 2 * Math.PI * r;
  const clamped = Math.max(0, Math.min(100, pct));
  // Keep a visible sliver for tiny but non-zero values.
  const shown = clamped > 0 ? Math.max(clamped, 2.5) : 0;
  const gid = `gauge-${id}`;
  return (
    <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} aria-hidden="true" className="shrink-0 -rotate-90">
      <defs>
        <linearGradient id={gid} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" style={{ stopColor: "var(--gauge-1)" }} />
          <stop offset="0.5" style={{ stopColor: "var(--gauge-2)" }} />
          <stop offset="1" style={{ stopColor: "var(--gauge-3)" }} />
        </linearGradient>
      </defs>
      <circle cx={size / 2} cy={size / 2} r={r} fill="none" style={{ stroke: "var(--gauge-track)" }} strokeWidth={stroke} />
      <circle
        cx={size / 2}
        cy={size / 2}
        r={r}
        fill="none"
        stroke={`url(#${gid})`}
        strokeWidth={stroke}
        strokeLinecap="round"
        strokeDasharray={`${(shown / 100) * c} ${c}`}
      />
    </svg>
  );
}
