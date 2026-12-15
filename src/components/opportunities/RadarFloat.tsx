/**
 * Radar hero art: round logos of the tokens and companies on the Radar drifting around radar
 * rings and a slow sweep. Pure CSS motion (each bubble has its own path, speed and delay); every
 * bubble links to its Radar page. Server component.
 */
export interface FloatBubble {
  key: string;
  href: string;
  logo: string;
  symbol: string;
  market: "crypto" | "stocks";
  hot: boolean;
}

/** Slots in % of the box (left, top) and size in px; the first ones are kept on small screens. */
const SLOTS: { x: number; y: number; size: number }[] = [
  { x: 44, y: 38, size: 84 },
  { x: 14, y: 14, size: 62 },
  { x: 72, y: 12, size: 66 },
  { x: 76, y: 62, size: 72 },
  { x: 16, y: 64, size: 64 },
  { x: 48, y: 78, size: 54 },
  { x: 2, y: 40, size: 50 },
  { x: 86, y: 36, size: 50 },
  { x: 34, y: 4, size: 46 },
  { x: 58, y: 2, size: 42 },
  { x: 30, y: 52, size: 44 },
  { x: 62, y: 46, size: 46 },
  { x: 90, y: 84, size: 40 },
  { x: 4, y: 86, size: 42 },
];

export function RadarFloat({ bubbles, label }: { bubbles: FloatBubble[]; label: string }) {
  const shown = bubbles.slice(0, SLOTS.length);
  return (
    <div className="radar-float-box relative" role="list" aria-label={label}>
      <span className="radar-rings" aria-hidden="true" />
      <span className="radar-sweep" aria-hidden="true" />
      {shown.map((b, i) => {
        const slot = SLOTS[i];
        return (
          <div
            key={b.key}
            role="listitem"
            className={`radar-bubble-slot radar-path-${(i % 4) + 1} ${i >= 8 ? "hidden sm:block" : ""}`}
            style={{
              left: `${slot.x}%`,
              top: `${slot.y}%`,
              ["--size" as string]: `${slot.size}px`,
              ["--dur" as string]: `${11 + ((i * 7) % 9)}s`,
              ["--delay" as string]: `${-((i * 13) % 11)}s`,
            }}
          >
            <a
              href={b.href}
              className={`radar-bubble ${b.market === "stocks" ? "radar-bubble-stock" : "radar-bubble-crypto"} ${b.hot ? "radar-bubble-hot" : ""}`}
              title={b.symbol}
            >
              {/* eslint-disable-next-line @next/next/no-img-element -- static export, self-hosted logos */}
              <img src={b.logo} alt="" loading="lazy" decoding="async" />
              <span className="radar-bubble-label">{b.symbol}</span>
            </a>
          </div>
        );
      })}
    </div>
  );
}
