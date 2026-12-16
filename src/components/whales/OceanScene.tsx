/**
 * Whale portal hero art: a deep-sea scene in pure CSS and SVG. Each whale is one of the day's biggest moves (its
 * size follows the dollar amount, its label says what moved and links to the transaction); small fish schools,
 * rising bubbles, light rays and a sonar ping fill the water. Each whale swims its own lane at its own speed.
 * With reduced motion the whales stay still at their places. Server component; artwork drawn here (no images).
 */
import type { CSSProperties } from "react";

export interface OceanWhale {
  key: string;
  href: string;
  label: string;
  sub: string;
  /** 0–1: share of the biggest move, sets the size. */
  weight: number;
  color: string;
}

/** Lanes in % of the box height and swim direction: neighbouring lanes swim opposite ways, so whales only cross. */
const LANES = [4, 26, 48, 70, 37];
const LEFTWARD = [false, true, false, true, true];
const BUBBLES = Array.from({ length: 16 }, (_, i) => ({
  left: (i * 37) % 100,
  size: 4 + ((i * 7) % 9),
  dur: 7 + ((i * 5) % 8),
  delay: -((i * 11) % 13),
}));
const SCHOOLS = [
  { top: 26, dur: 22, delay: -4, scale: 1 },
  { top: 60, dur: 30, delay: -17, scale: 0.8 },
  { top: 84, dur: 26, delay: -9, scale: 0.9 },
];

export function WhaleShape({ color, className = "" }: { color: string; className?: string }) {
  const id = `wg-${color.replace("#", "")}`;
  return (
    <svg viewBox="0 0 200 100" className={className} aria-hidden="true">
      <defs>
        <linearGradient id={id} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor={color} stopOpacity="0.95" />
          <stop offset="1" stopColor="#1e1b4b" stopOpacity="0.95" />
        </linearGradient>
      </defs>
      <g className="whale-tail">
        <path d="M36 52 L12 32 Q6 27 4 34 L16 52 L4 70 Q6 77 12 72 Z" fill={`url(#${id})`} />
      </g>
      <path d="M30 52 C38 30 90 20 132 24 C168 27 192 41 194 56 C192 71 168 81 128 81 C86 81 44 73 30 52 Z" fill={`url(#${id})`} />
      <path d="M74 71 C104 81 152 81 188 64 C174 77 146 84 114 82 C94 81 82 78 74 71 Z" fill="#e0f2fe" opacity="0.35" />
      <path d="M112 70 C106 82 98 89 86 92 C96 81 101 75 104 68 Z" fill={`url(#${id})`} opacity="0.9" />
      <path d="M150 62 Q170 66 190 59" stroke="#0b1020" strokeOpacity="0.45" strokeWidth="1.6" fill="none" />
      <circle cx="166" cy="50" r="2.6" fill="#0b1020" />
      <circle cx="166.8" cy="49.2" r="0.8" fill="#ffffff" />
      <path d="M60 40 C80 32 110 30 136 33" stroke="#ffffff" strokeOpacity="0.18" strokeWidth="3" strokeLinecap="round" fill="none" />
    </svg>
  );
}

function Fish() {
  return (
    <svg viewBox="0 0 40 20" className="ocean-fish-shape" aria-hidden="true">
      <path d="M4 10 C10 2 26 2 32 10 C26 18 10 18 4 10 Z" fill="currentColor" />
      <path d="M31 10 L40 3 L37 10 L40 17 Z" fill="currentColor" />
      <circle cx="9" cy="9" r="1.2" fill="#0b1020" />
    </svg>
  );
}

export function OceanScene({ whales, label }: { whales: OceanWhale[]; label: string }) {
  return (
    <div className="ocean" role="list" aria-label={label}>
      <span className="ocean-rays" aria-hidden="true" />
      <span className="ocean-sonar" aria-hidden="true" />
      <span className="ocean-sonar ocean-sonar-b" aria-hidden="true" />
      {BUBBLES.map((b, i) => (
        <span
          key={`b${i}`}
          className="ocean-bubble"
          aria-hidden="true"
          style={{ left: `${b.left}%`, ["--s" as string]: `${b.size}px`, ["--dur" as string]: `${b.dur}s`, ["--delay" as string]: `${b.delay}s` } as CSSProperties}
        />
      ))}
      {SCHOOLS.map((s, i) => (
        <div key={`s${i}`} className="ocean-school" aria-hidden="true" style={{ top: `${s.top}%`, ["--dur" as string]: `${s.dur}s`, ["--delay" as string]: `${s.delay}s`, ["--k" as string]: s.scale } as CSSProperties}>
          {[0, 1, 2, 3, 4].map((f) => (
            <span key={f} className="ocean-fish" style={{ ["--fx" as string]: `${(f % 3) * 22 + f * 6}px`, ["--fy" as string]: `${((f * 13) % 26) - 12}px`, ["--fd" as string]: `${-f * 0.3}s` } as CSSProperties}>
              <Fish />
            </span>
          ))}
        </div>
      ))}
      {whales.map((w, i) => {
        const width = Math.round(80 + 85 * Math.sqrt(Math.max(0.02, w.weight)));
        return (
          <div
            key={w.key}
            role="listitem"
            className={`ocean-whale ${LEFTWARD[i % LEFTWARD.length] ? "ocean-whale-left" : ""} ${i >= 3 ? "hidden sm:block" : ""}`}
            style={{ top: `${LANES[i % LANES.length]}%`, zIndex: 10 - i, ["--w" as string]: `${width}px`, ["--dur" as string]: `${34 + ((i * 9) % 16)}s`, ["--delay" as string]: `${-((i * 23) % 37)}s`, ["--rest" as string]: 12 + ((i * 29) % 62) } as CSSProperties}
          >
            <a href={w.href} target="_blank" rel="noopener noreferrer nofollow" className="ocean-whale-link" title={`${w.label} · ${w.sub}`}>
              <span className="ocean-whale-bob">
                <WhaleShape color={w.color} className="ocean-whale-shape" />
              </span>
              <span className="ocean-whale-tag">
                <span className="font-semibold text-text">{w.label}</span>
                <span className="text-muted">{w.sub}</span>
              </span>
            </a>
          </div>
        );
      })}
      <span className="ocean-floor" aria-hidden="true" />
    </div>
  );
}
