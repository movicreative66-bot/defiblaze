/** Token badge: the token's logo when configured, otherwise its symbol letters on its accent color. */
export function TokenBadge({ symbol, color, logo, size = 28 }: { symbol: string; color: string; logo?: string; size?: number }) {
  if (logo) {
    return (
      // Static export: next/image optimization is off, so a plain <img> is the simplest correct choice.
      // eslint-disable-next-line @next/next/no-img-element
      <img
        src={logo}
        alt=""
        aria-hidden="true"
        width={size}
        height={size}
        loading="lazy"
        decoding="async"
        className="shrink-0 rounded-full"
        style={{ width: size, height: size }}
      />
    );
  }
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
