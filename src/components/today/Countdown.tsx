"use client";

import { useTranslations } from "next-intl";
import { useSyncExternalStore } from "react";

const TICK = 30_000;
function subscribe(onChange: () => void) {
  const id = setInterval(onChange, TICK);
  return () => clearInterval(id);
}
const getNow = () => Math.floor(Date.now() / TICK) * TICK;
const getServerNow = () => null;

/**
 * Time left until a day (UTC midnight): "Today", "Tomorrow" or "3 d 4 h 12 m", ticking every 30 s.
 * Before hydration it shows the whole days counted at build time.
 */
export function Countdown({ date, buildDays }: { date: string; buildDays: number }) {
  const t = useTranslations("today.countdown");
  const now = useSyncExternalStore(subscribe, getNow, getServerNow);
  const target = Date.parse(`${date}T00:00:00Z`);
  if (now === null) {
    return <span>{buildDays <= 0 ? t("today") : buildDays === 1 ? t("tomorrow") : t("days", { n: buildDays })}</span>;
  }
  const ms = target - now;
  const endOfDay = target + 86_400_000;
  if (ms <= 0) return <span className="text-blaze-3">{now < endOfDay ? t("today") : t("due")}</span>;
  const d = Math.floor(ms / 86_400_000);
  const h = Math.floor((ms % 86_400_000) / 3_600_000);
  const m = Math.floor((ms % 3_600_000) / 60_000);
  return (
    <span className="tabular-nums">
      {d > 0 ? t("dhm", { d, h, m }) : t("hm", { h, m })}
    </span>
  );
}
