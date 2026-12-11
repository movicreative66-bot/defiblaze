/**
 * Decorative hero art: the token logo inside a glowing halo, with soft floating spheres.
 * Pure CSS/SVG, hidden from assistive tech. Motion stops with prefers-reduced-motion (globals.css).
 */
export function TokenArt({ logo, symbol, color }: { logo?: string; symbol: string; color: string }) {
  return (
    <div aria-hidden="true" className="relative mx-auto size-[220px] shrink-0 sm:size-[250px]">
      {/* Outer glow */}
      <div
        className="absolute inset-0 rounded-full blur-2xl"
        style={{ background: "radial-gradient(circle, rgba(192,76,240,0.45), rgba(124,58,237,0.15) 55%, transparent 72%)" }}
      />
      {/* Halo ring */}
      <div
        className="absolute inset-[22px] rounded-full"
        style={{
          background: "radial-gradient(circle at 35% 30%, rgba(255,255,255,0.22), rgba(255,111,181,0.10) 45%, rgba(124,58,237,0.18) 75%)",
          boxShadow: "inset 0 0 0 1px rgba(233,213,255,0.25), 0 0 60px -10px rgba(255,111,181,0.55)",
        }}
      />
      {/* Logo disc */}
      <div className="absolute inset-[52px] flex items-center justify-center rounded-full sm:inset-[58px]">
        {logo ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={logo}
            alt=""
            className="size-full rounded-full"
            style={{ boxShadow: "0 18px 40px -12px rgba(255,111,181,0.6)" }}
          />
        ) : (
          <span className="flex size-full items-center justify-center rounded-full text-3xl font-bold text-white" style={{ background: color }}>
            {symbol}
          </span>
        )}
      </div>
      {/* Floating spheres */}
      <Orb className="left-[6%] top-[14%] size-9" from="#ff9ad0" to="#c04cf0" delay="0s" />
      <Orb className="right-[4%] top-[8%] size-6" from="#e9d5ff" to="#8b5cf6" delay="1.2s" />
      <Orb className="right-[0%] bottom-[22%] size-11" from="#ffb38a" to="#ff6fb5" delay="0.6s" />
      <Orb className="left-[14%] bottom-[6%] size-5" from="#a5f3fc" to="#7c8cff" delay="1.8s" />
      <Orb className="left-[-2%] top-[52%] size-4" from="#f5d0fe" to="#c04cf0" delay="2.4s" />
    </div>
  );
}

function Orb({ className, from, to, delay }: { className: string; from: string; to: string; delay: string }) {
  return (
    <span
      className={`hero-orb absolute rounded-full ${className}`}
      style={{
        background: `radial-gradient(circle at 32% 28%, #ffffff 0%, ${from} 28%, ${to} 100%)`,
        boxShadow: `0 8px 24px -6px ${to}`,
        animationDelay: delay,
      }}
    />
  );
}
