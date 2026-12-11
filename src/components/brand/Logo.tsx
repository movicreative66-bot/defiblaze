/**
 * DefiBlaze logo: a flame (violet by default, recolored by the page theme) drawn as two soft, layered tongues (no wordmark).
 * The same flame is used for the favicon (src/app/icon.svg) and the Open Graph image.
 */
export const FLAME_OUTER =
  "M16.4 1.6c.5 3.9 3.3 6.2 5.6 8.9 2.3 2.7 4 5.6 4 9.2 0 5.9-4.5 10.7-10 10.7S6 25.6 6 19.9c0-3.4 1.6-6.4 4.1-8.3-.2 2.3.5 4.4 2.2 5.6-.6-4.9 1.1-11.1 4.1-15.6Z";
export const FLAME_INNER =
  "M16.6 13.6c3 2.6 5.2 5 5.2 8.3 0 3.4-2.6 6.1-5.8 6.1s-5.8-2.7-5.8-6.1c0-1.9.9-3.6 2.3-4.7.1 1.5.8 2.6 1.9 3.1-.2-2.4.6-4.8 2.2-6.7Z";

export function FlameMark({ size = 24, idSuffix = "mark" }: { size?: number; idSuffix?: string }) {
  const outer = `db-flame-o-${idSuffix}`;
  const inner = `db-flame-i-${idSuffix}`;
  return (
    <svg width={size} height={size} viewBox="0 0 32 32" aria-hidden="true" focusable="false">
      <defs>
        <linearGradient id={outer} x1="0.2" y1="1" x2="0.7" y2="0">
          <stop offset="0" style={{ stopColor: "var(--logo-1)" }} />
          <stop offset="0.6" style={{ stopColor: "var(--logo-2)" }} />
          <stop offset="1" style={{ stopColor: "var(--logo-3)" }} />
        </linearGradient>
        <linearGradient id={inner} x1="0.5" y1="1" x2="0.5" y2="0">
          <stop offset="0" style={{ stopColor: "var(--logo-4)" }} />
          <stop offset="1" style={{ stopColor: "var(--logo-5)" }} />
        </linearGradient>
      </defs>
      <path fill={`url(#${outer})`} d={FLAME_OUTER} />
      <path fill={`url(#${inner})`} d={FLAME_INNER} opacity="0.95" />
    </svg>
  );
}

/** Brand mark only (the flame); the accessible name comes from the surrounding link. */
export function Logo({ idSuffix = "logo", className = "", size = 30 }: { idSuffix?: string; className?: string; size?: number }) {
  return (
    <span className={`inline-flex items-center ${className}`}>
      <FlameMark size={size} idSuffix={idSuffix} />
      <span className="sr-only">DefiBlaze</span>
    </span>
  );
}
