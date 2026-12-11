"use client";

import { useLocale, useTranslations } from "next-intl";
import { useSyncExternalStore } from "react";
import { formatDateTimeUtc, formatRelative } from "@/lib/format";
import type { Meta } from "@/lib/schemas";

const MINUTE = 60_000;
const STALE_AFTER_MS = 3 * 60 * MINUTE; // market data refreshes every 2 h

// Current time, bucketed per minute. `null` during server render / hydration.
function subscribe(onChange: () => void) {
  const id = setInterval(onChange, MINUTE);
  return () => clearInterval(id);
}
const getNow = () => Math.floor(Date.now() / MINUTE) * MINUTE;
const getServerNow = () => null;

export function UpdatedBadge({ updatedAt }: { updatedAt: Meta["updatedAt"] }) {
  const t = useTranslations("header");
  const locale = useLocale();
  const now = useSyncExternalStore(subscribe, getNow, getServerNow);

  const entries = (["market", "protocol", "burns"] as const).map((k) => [k, updatedAt[k]] as const);
  const latest = entries
    .map(([, v]) => v)
    .filter((v): v is string => v !== null)
    .sort()
    .at(-1);
  if (!latest) return null;

  const fresh = now === null || !updatedAt.market || now - new Date(updatedAt.market).getTime() < STALE_AFTER_MS;
  const ago = now === null ? `${formatDateTimeUtc(latest, locale)} UTC` : formatRelative(latest, new Date(now), locale);

  return (
    <div className="group relative">
      <button
        type="button"
        className="flex h-9 items-center gap-2 rounded-lg px-2 text-xs text-muted hover:text-text"
        aria-describedby="updated-detail"
      >
        <span className="relative flex size-2">
          <span
            className={`absolute inline-flex size-full rounded-full opacity-60 motion-safe:animate-ping ${fresh ? "bg-up" : "bg-amber-400"}`}
          />
          <span className={`relative inline-flex size-2 rounded-full ${fresh ? "bg-up" : "bg-amber-400"}`} />
        </span>
        <span className="hidden sm:inline">{t("updated", { ago })}</span>
      </button>
      <div
        id="updated-detail"
        role="tooltip"
        className="invisible absolute right-0 top-11 z-50 w-64 rounded-xl border border-border-strong bg-surface-2 p-3 text-xs opacity-0 shadow-2xl shadow-black/60 transition-opacity group-focus-within:visible group-focus-within:opacity-100 group-hover:visible group-hover:opacity-100"
      >
        <p className="mb-2 text-muted">{t("updatedDetail")}</p>
        <dl className="space-y-1">
          {entries.map(([k, v]) => (
            <div key={k} className="flex justify-between gap-3">
              <dt className="text-muted">{t(`sources.${k}`)}</dt>
              <dd className="num text-text">{v ? formatDateTimeUtc(v, locale) : "—"}</dd>
            </div>
          ))}
        </dl>
      </div>
    </div>
  );
}
