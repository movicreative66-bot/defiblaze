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
          <stop offset="0" stopColor="#2EE6F0" />
          <stop offset="0.5" stopColor="#7C8CFF" />
          <stop offset="1" stopColor="#FF6FB5" />
        </linearGradient>
      </defs>
      <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="rgba(196,181,253,0.10)" strokeWidth={stroke} />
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
