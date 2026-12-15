/**
 * Home hero art: round logos of the tracked tokens (burns and buybacks) and of companies that buy
 * back their shares rising like embers out of a glowing fire, with small sparks. Pure CSS motion
 * (each ember has its own lane, sway, speed and delay; hovering one stops it so it can be clicked).
 * Every ember links to its page. Server component.
 */
export interface Ember {
  key: string;
  href: string;
  logo: string;
  symbol: string;
  kind: "token" | "company";
}

/** Lanes in % of the box width and size in px; the first ones are kept on small screens. */
const LANES: { x: number; size: number }[] = [
  { x: 50, size: 78 },
  { x: 20, size: 62 },
  { x: 80, size: 64 },
  { x: 35, size: 54 },
  { x: 66, size: 58 },
  { x: 14, size: 48 },
  { x: 86, size: 48 },
  { x: 50, size: 52 },
  { x: 27, size: 46 },
  { x: 74, size: 46 },
  { x: 42, size: 42 },
  { x: 58, size: 44 },
  { x: 20, size: 40 },
  { x: 80, size: 40 },
  { x: 32, size: 40 },
  { x: 68, size: 40 },
];

const SPARKS = 14;

export function EmberFloat({ embers, label, legend }: { embers: Ember[]; label: string; legend: { tokens: string; companies: string } }) {
  const shown = embers.slice(0, LANES.length);
  const n = shown.length;
  return (
    <div className="ember-box relative" role="list" aria-label={label}>
      <span className="ember-heat" aria-hidden="true" />
      <span className="ember-fire" aria-hidden="true" />
      {Array.from({ length: SPARKS }, (_, i) => (
        <span
          key={`s${i}`}
          className="ember-spark"
          aria-hidden="true"
          style={{
            left: `${6 + ((i * 37) % 88)}%`,
            ["--dur" as string]: `${3.2 + ((i * 7) % 5) * 0.6}s`,
            ["--delay" as string]: `${-((i * 0.53) % 1) * 4}s`,
            ["--sway" as string]: `${(i % 2 ? 1 : -1) * (8 + ((i * 5) % 14))}px`,
          }}
        />
      ))}
      {shown.map((e, i) => {
        const lane = LANES[i];
        const dur = 13 + ((i * 5) % 7);
        return (
          <div
            key={e.key}
            role="listitem"
            className={`ember-slot ${i >= 9 ? "hidden sm:block" : ""}`}
            style={{
              left: `${lane.x}%`,
              ["--size" as string]: `${lane.size}px`,
              ["--dur" as string]: `${dur}s`,
              // Spread evenly along the climb so the box is always full.
              ["--delay" as string]: `${-((i / n) * dur + (i % 3) * 1.3).toFixed(2)}s`,
              ["--sway" as string]: `${(i % 2 ? 1 : -1) * (14 + ((i * 7) % 18))}px`,
            }}
          >
            <a href={e.href} className={`ember ${e.kind === "company" ? "ember-company" : "ember-token"}`} title={e.symbol}>
              {/* eslint-disable-next-line @next/next/no-img-element -- static export, self-hosted logos */}
              <img src={e.logo} alt="" loading="lazy" decoding="async" />
              <span className="ember-label">{e.symbol}</span>
            </a>
          </div>
        );
      })}
      <p className="ember-legend" aria-hidden="true">
        <span>
          <i className="ember-dot ember-dot-token" />
          {legend.tokens}
        </span>
        <span>
          <i className="ember-dot ember-dot-company" />
          {legend.companies}
        </span>
      </p>
    </div>
  );
}
