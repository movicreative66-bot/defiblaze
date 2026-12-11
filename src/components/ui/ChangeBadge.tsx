import { ArrowDownRight, ArrowUpRight, Minus } from "lucide-react";
import { formatPct } from "@/lib/format";
import type { Change } from "@/lib/schemas";

/** Colored % change. The period label is rendered by the caller, next to it. Hook-free: works anywhere. */
export function ChangeBadge({ change, locale, naLabel = "—" }: { change: Change; locale: string; naLabel?: string }) {
  if (change.pct === null) {
    return <span className="text-muted">{naLabel}</span>;
  }
  const flat = Math.abs(change.pct) < 0.05;
  const up = change.pct > 0;
  const Icon = flat ? Minus : up ? ArrowUpRight : ArrowDownRight;
  const color = flat ? "text-muted" : up ? "text-up" : "text-down";
  return (
    <span className={`num inline-flex items-center gap-0.5 font-medium ${color}`}>
      <Icon className="size-3.5" aria-hidden="true" />
      {formatPct(change.pct, locale, 1, true)}
    </span>
  );
}
