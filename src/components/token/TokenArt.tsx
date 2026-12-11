import { FLAME_INNER, FLAME_OUTER } from "../brand/Logo";

/**
 * Decorative hero art: the token logo inside a glowing halo, with spheres orbiting around it.
 * Hovering the art sets the spheres on fire; leaving it plays the same transition backwards.
 * Pure CSS (see `.token-art` in globals.css); hidden from assistive tech. Motion stops with
 * prefers-reduced-motion.
 */

interface OrbSpec {
  angle: number; // degrees, 0 = right, clockwise
  size: number; // px at the 250px art size
  from: string;
  to: string;
  float: string; // float animation delay
}

const ORBS: OrbSpec[] = [
  { angle: -128, size: 34, from: "#ff9ad0", to: "#c04cf0", float: "0s" },
  { angle: -52, size: 22, from: "#e9d5ff", to: "#8b5cf6", float: "1.2s" },
  { angle: 22, size: 40, from: "#ffb38a", to: "#ff6fb5", float: "0.6s" },
  { angle: 108, size: 20, from: "#a5f3fc", to: "#7c8cff", float: "1.8s" },
  { angle: 168, size: 16, from: "#f5d0fe", to: "#c04cf0", float: "2.4s" },
];

const ORBIT_RADIUS = 44; // % of the art box

export function TokenArt({ logo, symbol, color }: { logo?: string; symbol: string; color: string }) {
  return (
    <div aria-hidden="true" className="token-art relative mx-auto size-[220px] shrink-0 sm:size-[250px]">
      {/* Outer glow */}
      <div
        className="art-glow absolute inset-0 rounded-full blur-2xl"
        style={{ background: "radial-gradient(circle, rgba(192,76,240,0.45), rgba(124,58,237,0.15) 55%, transparent 72%)" }}
      />
      {/* Halo ring */}
      <div className="art-halo absolute inset-[22px] rounded-full" />
      {/* Logo disc */}
      <div className="art-logo absolute inset-[52px] flex items-center justify-center rounded-full sm:inset-[58px]">
        {logo ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={logo} alt="" className="size-full rounded-full" />
        ) : (
          <span className="flex size-full items-center justify-center rounded-full text-3xl font-bold text-white" style={{ background: color }}>
            {symbol}
          </span>
        )}
      </div>

      {/* Orbiting spheres: the ring spins, each sphere counter-spins so its flame stays upright. */}
      <div className="art-orbit absolute inset-0">
        {ORBS.map((o, i) => {
          const rad = (o.angle * Math.PI) / 180;
          return (
            <div
              key={i}
              className="art-slot absolute"
              style={{
                left: `${50 + ORBIT_RADIUS * Math.cos(rad)}%`,
                top: `${50 + ORBIT_RADIUS * Math.sin(rad)}%`,
                width: o.size,
                height: o.size,
              }}
            >
              <div className="art-upright relative size-full">
                <div className="hero-orb relative size-full" style={{ animationDelay: o.float }}>
                  <Fire delay={i * 60} />
                  <span
                    className="art-orb absolute inset-0 rounded-full"
                    style={{
                      background: `radial-gradient(circle at 32% 28%, #ffffff 0%, ${o.from} 28%, ${o.to} 100%)`,
                      boxShadow: `0 8px 24px -6px ${o.to}`,
                      transitionDelay: `${i * 60}ms`,
                    }}
                  />
                  <span className="art-heat absolute inset-0 rounded-full" style={{ transitionDelay: `${i * 60}ms` }} />
                </div>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

/** Flame that grows out of a sphere on hover. */
function Fire({ delay }: { delay: number }) {
  return (
    <span className="art-fire" style={{ transitionDelay: `${delay}ms` }}>
      <svg viewBox="0 0 32 32" className="art-fire-flame size-full">
        <defs>
          <linearGradient id="art-fire-o" x1="0.5" y1="1" x2="0.5" y2="0">
            <stop offset="0" stopColor="#ff3d6e" />
            <stop offset="0.5" stopColor="#ff7a2f" />
            <stop offset="1" stopColor="#ffc24a" />
          </linearGradient>
          <linearGradient id="art-fire-i" x1="0.5" y1="1" x2="0.5" y2="0">
            <stop offset="0" stopColor="#ffd9a0" />
            <stop offset="1" stopColor="#fff6d6" />
          </linearGradient>
        </defs>
        <path fill="url(#art-fire-o)" d={FLAME_OUTER} />
        <path fill="url(#art-fire-i)" d={FLAME_INNER} />
      </svg>
    </span>
  );
}
