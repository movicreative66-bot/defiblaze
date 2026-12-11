/** Generic token badge (symbol letters on the token's accent color). We do not ship third-party logos. */
export function TokenBadge({ symbol, color, size = 28 }: { symbol: string; color: string; size?: number }) {
  return (
    <span
      aria-hidden="true"
      className="inline-flex shrink-0 items-center justify-center rounded-full font-semibold text-white"
      style={{
        width: size,
        height: size,
        fontSize: Math.round(size * 0.32),
        background: `radial-gradient(120% 120% at 30% 20%, ${color}, ${color}99 60%, ${color}55)`,
        boxShadow: `inset 0 0 0 1px rgba(255,255,255,0.18), 0 0 0 1px rgba(0,0,0,0.4)`,
      }}
    >
      {symbol.slice(0, 3)}
    </span>
  );
}
