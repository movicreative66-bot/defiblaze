const PALETTE = ["#9f6bff", "#d45cf5", "#ff6fb5", "#7c8cff", "#2ee6f0", "#f5a524", "#4ade80", "#f87171"];

/** Stable badge color for tokens without a logo. */
export function tokenColor(id: string): string {
  let h = 0;
  for (const ch of id) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  return PALETTE[h % PALETTE.length];
}
