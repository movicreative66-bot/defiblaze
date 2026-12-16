"use client";

import { CheckCircle2, Loader2, Send } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { useEffect, useState } from "react";

type State =
  | { kind: "loading" }
  | { kind: "missing" }
  | { kind: "pending"; tries: number }
  | { kind: "paid"; user: string; paidUntil: number | null; bot: string }
  | { kind: "error" };

const POLL_MS = 10_000;
/** About 40 minutes: past that, the payment is late enough to ask the buyer to come back later. */
const MAX_TRIES = 240;

/** Reads ?order=KEY, asks /api/order until the payment is confirmed, then shows the bot link. */
export function PremiumStatus() {
  const t = useTranslations("premiumPage");
  const locale = useLocale();
  const [state, setState] = useState<State>({ kind: "loading" });

  useEffect(() => {
    const key = new URLSearchParams(window.location.search).get("order") ?? "";
    let alive = true;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const check = async (tries: number) => {
      if (!/^[A-Za-z0-9_-]{8,64}$/.test(key)) {
        setState({ kind: "missing" });
        return;
      }
      try {
        const r = await fetch(`/api/order?id=${encodeURIComponent(key)}`, {
          cache: "no-store",
        });
        const d = (await r.json()) as {
          status?: string;
          user?: string;
          paidUntil?: number | null;
          bot?: string;
        };
        if (!alive) return;
        if (r.ok && d.status === "paid" && d.user && d.bot) {
          setState({
            kind: "paid",
            user: d.user,
            paidUntil: d.paidUntil ?? null,
            bot: d.bot,
          });
          return;
        }
        if (!r.ok) throw new Error(String(r.status));
        setState({ kind: "pending", tries });
      } catch {
        if (alive) setState({ kind: "error" });
        return;
      }
      if (tries < MAX_TRIES)
        timer = setTimeout(() => void check(tries + 1), POLL_MS);
    };
    timer = setTimeout(() => void check(1), 0);
    return () => {
      alive = false;
      clearTimeout(timer);
    };
  }, []);

  const box = "panel p-5 sm:p-6";
  if (state.kind === "loading" || state.kind === "pending") {
    const late = state.kind === "pending" && state.tries >= MAX_TRIES;
    return (
      <div className={box} role="status" aria-live="polite">
        <div className="flex items-center gap-3">
          <Loader2
            className={`size-6 text-[#9b8cff] ${late ? "" : "animate-spin"}`}
            aria-hidden="true"
          />
          <p className="font-semibold text-text">
            {late ? t("lateTitle") : t("pendingTitle")}
          </p>
        </div>
        <p className="mt-2 text-[15px] text-[var(--body-strong)]">
          {late ? t("lateText") : t("pendingText")}
        </p>
      </div>
    );
  }
  if (state.kind === "missing" || state.kind === "error") {
    return (
      <div className={box} role="alert">
        <p className="font-semibold text-text">
          {t(state.kind === "missing" ? "missingTitle" : "errorTitle")}
        </p>
        <p className="mt-2 text-[15px] text-[var(--body-strong)]">
          {t(state.kind === "missing" ? "missingText" : "errorText")}
        </p>
      </div>
    );
  }
  const until = state.paidUntil
    ? new Date(state.paidUntil).toLocaleDateString(
        locale === "es" ? "es-AR" : "en-US",
        {
          day: "numeric",
          month: "long",
          year: "numeric",
        },
      )
    : null;
  return (
    <div className="premium-frame rounded-3xl p-[2px]">
      <div className="rounded-[22px] bg-[#0b0817] p-5 sm:p-7">
        <div className="flex items-center gap-3">
          <CheckCircle2 className="size-7 text-up" aria-hidden="true" />
          <p className="text-xl font-bold text-text">{t("paidTitle")}</p>
        </div>
        <p className="mt-2 text-[15px] text-[var(--body-strong)]">
          {until ? t("paidUntil", { date: until }) : null}{" "}
          {t("paidText", { user: state.user })}
        </p>
        <a
          href={state.bot}
          target="_blank"
          rel="noopener noreferrer"
          className="premium-cta mt-5 flex w-full items-center justify-center gap-2 rounded-xl py-4 text-lg font-black text-black transition-transform hover:-translate-y-px"
        >
          <Send className="size-5" aria-hidden="true" /> {t("join")}
        </a>
        <p className="mt-3 text-center text-xs text-muted">
          {t("joinNote", { user: state.user })}
        </p>
      </div>
    </div>
  );
}
