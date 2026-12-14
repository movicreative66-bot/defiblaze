import type { Status } from "@/lib/opportunities";

/** Status pill colors, shared by server cards and client components. */
export const STATUS_STYLE: Record<Status, string> = {
  hot: "bg-gradient-to-r from-orange-500/25 to-pink-500/25 text-orange-200 ring-1 ring-orange-400/40",
  near: "bg-amber-300/10 text-amber-200 ring-1 ring-amber-300/25",
  watch: "bg-surface-2 text-muted ring-1 ring-border",
  none: "bg-surface-2 text-muted/80 ring-1 ring-border",
};
