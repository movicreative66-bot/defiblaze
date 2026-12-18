"use client";

import { Check, Gem, Lock, QrCode, Send, X } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { useEffect, useId, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { normalizeTelegramUser, offerAt, PREMIUM } from "@/lib/premium";

/** What the channel brings; `glow` cards are highlighted with a colored frame. */
const FEATURES: { key: string; icon: string; glow?: string; tag?: string; chips?: number }[] = [
  { key: "whales", icon: "🐋", glow: "from-[#22d3ee] via-[#34e39a] to-[#22d3ee] shadow-[0_0_28px_-8px_#22d3ee]", tag: "from-[#34e39a] to-[#22d3ee]" },
  { key: "burns", icon: "🔥" },
  { key: "revenue", icon: "📊" },
  { key: "agent", icon: "🤖", glow: "from-[#ffb648] via-[#ff3d81] to-[#a855f7] shadow-[0_0_28px_-8px_#ff3d81]", tag: "from-[#a855f7] to-[#ff3d81]", chips: 4 },
  { key: "news", icon: "🌍" },
];

function Feature({ f, t }: { f: (typeof FEATURES)[number]; t: ReturnType<typeof useTranslations<"premium">> }) {
  const body = (
    <div className="flex gap-3">
      <span className="flex size-9 shrink-0 items-center justify-center rounded-xl border border-border-strong bg-surface text-lg" aria-hidden="true">
        {f.icon}
      </span>
      <div className="min-w-0">
        {f.tag ? (
          <span className={`mb-1 inline-block rounded-full bg-gradient-to-r ${f.tag} px-2 py-0.5 text-[10px] font-extrabold uppercase tracking-wider text-black`}>
            {t(`features.${f.key}.tag`)}
          </span>
        ) : null}
        <p className={`text-sm font-extrabold leading-snug ${f.glow ? "premium-text" : "text-text"}`}>{t(`features.${f.key}.title`)}</p>
        <p className="mt-0.5 text-[13px] leading-snug text-muted">{t(`features.${f.key}.text`)}</p>
        {f.chips ? (
          <ul className="mt-2 flex flex-wrap gap-1.5">
            {Array.from({ length: f.chips }, (_, i) => (
              <li key={i} className="flex items-center gap-1 rounded-full border border-up/50 bg-up/10 px-2 py-0.5 text-[11px] font-semibold text-up">
                <Check className="size-3" aria-hidden="true" />
                {t(`features.${f.key}.chip${i + 1}`)}
              </li>
            ))}
          </ul>
        ) : null}
        {f.glow ? <p className="mt-1.5 text-[13px] font-bold leading-snug text-up">{t(`features.${f.key}.accent`)}</p> : null}
      </div>
    </div>
  );
  if (!f.glow) return <li className="px-1">{body}</li>;
  return (
    <li className={`rounded-2xl bg-gradient-to-r p-[1.5px] ${f.glow}`}>
      <div className="rounded-[15px] bg-[#0b0817] p-3">{body}</div>
    </li>
  );
}

function useNow(active: boolean): number {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (!active) return;
    const first = setTimeout(() => setNow(Date.now()), 0);
    const id = setInterval(() => setNow(Date.now()), 1000);
    return () => {
      clearTimeout(first);
      clearInterval(id);
    };
  }, [active]);
  return now;
}

function Countdown({ endsAt, now }: { endsAt: number; now: number }) {
  const t = useTranslations("premium");
  const left = Math.max(0, endsAt - now);
  const parts = [
    { v: Math.floor(left / 86400_000), l: t("days") },
    { v: Math.floor(left / 3600_000) % 24, l: t("hours") },
    { v: Math.floor(left / 60_000) % 60, l: t("minutes") },
    { v: Math.floor(left / 1000) % 60, l: t("seconds") },
  ];
  return (
    <div
      className="grid grid-cols-4 gap-1.5"
      role="timer"
      aria-label={t("countdownLabel")}
    >
      {parts.map((p) => (
        <div
          key={p.l}
          className="rounded-lg border border-border-strong bg-surface-2/80 py-1.5 text-center"
        >
          <div className="font-mono text-lg font-bold tabular-nums text-text sm:text-xl">
            {String(p.v).padStart(2, "0")}
          </div>
          <div className="text-[10px] uppercase tracking-wider text-muted">
            {p.l}
          </div>
        </div>
      ))}
    </div>
  );
}

const AUTO_KEY = "defiblaze.premiumAutoShown";
const AUTO_DELAY_MS = 5_000;
const AUTO_EVERY_MS = 3 * 86_400_000;

export function PremiumButton() {
  const t = useTranslations("premium");
  const [open, setOpen] = useState(false);
  const locale = useLocale();
  const [step, setStep] = useState<"offer" | "form" | "soon">("offer");
  const [taken, setTaken] = useState<number>(PREMIUM.launchTaken);
  const [paying, setPaying] = useState(false);
  const [payError, setPayError] = useState(false);
  const [user, setUser] = useState("");
  const [agree, setAgree] = useState(false);
  const [touched, setTouched] = useState(false);
  const now = useNow(open);
  const offer = offerAt(now, taken);
  const dialogRef = useRef<HTMLDivElement>(null);
  const titleId = useId();
  const inputId = useId();
  const helpId = useId();
  const valid = normalizeTelegramUser(user);

  // Renewal links from the bot open the box directly (/?premium=1). Otherwise it opens by itself 5 seconds after
  // arriving, at most once every 3 days per browser, and never on the payment page.
  useEffect(() => {
    if (new URLSearchParams(window.location.search).has("premium")) {
      const id = setTimeout(() => setOpen(true), 0);
      return () => clearTimeout(id);
    }
    if (window.location.pathname.includes("/premium")) return;
    let last = 0;
    try {
      last = Number(localStorage.getItem(AUTO_KEY)) || 0;
    } catch {
      return;
    }
    if (Date.now() - last < AUTO_EVERY_MS) return;
    const id = setTimeout(() => {
      try {
        localStorage.setItem(AUTO_KEY, String(Date.now()));
      } catch {
        // Storage blocked: still show it this once.
      }
      setOpen(true);
    }, AUTO_DELAY_MS);
    return () => clearTimeout(id);
  }, []);

  // Real launch slots taken, from paid memberships.
  useEffect(() => {
    if (!open) return;
    let alive = true;
    fetch("/api/offer")
      .then((r) => (r.ok ? r.json() : null))
      .then((d: { taken?: unknown } | null) => {
        if (alive && typeof d?.taken === "number") setTaken(d.taken);
      })
      .catch(() => undefined);
    return () => {
      alive = false;
    };
  }, [open]);

  const pay = async (username: string) => {
    setPaying(true);
    setPayError(false);
    try {
      const r = await fetch("/api/checkout", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ user: username, locale }),
      });
      const d = (await r.json().catch(() => null)) as { url?: unknown; error?: unknown } | null;
      if (r.ok && typeof d?.url === "string") {
        window.location.href = d.url;
        return;
      }
      if (d?.error === "not_configured") setStep("soon");
      else setPayError(true);
    } catch {
      setPayError(true);
    }
    setPaying(false);
  };

  useEffect(() => {
    if (!open) return;
    const prev = document.activeElement as HTMLElement | null;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
      if (e.key === "Tab" && dialogRef.current) {
        const f =
          dialogRef.current.querySelectorAll<HTMLElement>("button, a, input");
        const first = f[0];
        const last = f[f.length - 1];
        if (e.shiftKey && document.activeElement === first) {
          e.preventDefault();
          last.focus();
        } else if (!e.shiftKey && document.activeElement === last) {
          e.preventDefault();
          first.focus();
        }
      }
    };
    document.addEventListener("keydown", onKey);
    const overflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    dialogRef.current?.querySelector<HTMLElement>("button, input")?.focus();
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = overflow;
      prev?.focus();
    };
  }, [open]);

  useEffect(() => {
    if (open)
      dialogRef.current
        ?.querySelector<HTMLElement>(step === "form" ? "input" : "button")
        ?.focus();
  }, [step, open]);

  const close = () => {
    setOpen(false);
    setStep("offer");
  };

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        aria-label={t("button")}
        aria-haspopup="dialog"
        className="premium-pill group relative rounded-full p-[1.5px] transition-transform duration-300 hover:-translate-y-px focus-visible:outline-none"
      >
        <span className="relative flex items-center gap-1.5 rounded-full bg-bg/90 px-1.5 py-1.5 min-[380px]:px-2 text-[13px] font-bold tracking-[0.02em] sm:px-3.5">
          <Gem className="premium-gem size-4" aria-hidden="true" />
          <span className="premium-text hidden sm:inline">{t("button")}</span>
        </span>
      </button>

      {open
        ? createPortal(
            <div
              className="fixed inset-0 z-[60] flex items-end justify-center bg-black/70 backdrop-blur-sm sm:items-center sm:p-4"
              onMouseDown={(e) => e.target === e.currentTarget && close()}
            >
              <div
                ref={dialogRef}
                role="dialog"
                aria-modal="true"
                aria-labelledby={titleId}
                className="premium-frame relative max-h-[94dvh] w-full max-w-[440px] overflow-y-auto rounded-t-3xl p-[2px] sm:rounded-3xl"
              >
                <div className="relative rounded-t-[22px] bg-[#0b0817] px-5 pb-6 pt-5 sm:rounded-[22px] sm:px-7">
                  <button
                    type="button"
                    onClick={close}
                    aria-label={t("close")}
                    className="absolute right-3 top-3 rounded-full p-2 text-muted transition-colors hover:bg-surface-2 hover:text-text"
                  >
                    <X className="size-5" aria-hidden="true" />
                  </button>

                  <div className="flex items-center gap-2">
                    <Gem className="premium-gem size-5" aria-hidden="true" />
                    <h2
                      id={titleId}
                      className="premium-text text-lg font-extrabold tracking-tight"
                    >
                      {t("title")}
                    </h2>
                  </div>
                  <p className="mt-1 text-sm text-muted">{t("subtitle")}</p>

                  {step === "offer" ? (
                    <>
                      <div className="mt-5">
                        {offer.launch ? (
                          <span className="inline-flex items-center gap-1.5 rounded-full bg-gradient-to-r from-[#ff3d81] to-[#ffb648] px-2.5 py-0.5 text-[11px] font-bold uppercase tracking-wider text-black">
                            {t("launch")} · −{offer.discountPct}%
                          </span>
                        ) : null}
                        <div className="mt-2 flex items-end gap-3">
                          {offer.launch ? (
                            <span className="pb-2 text-2xl font-semibold text-muted line-through decoration-down decoration-2">
                              US${offer.regularUsd}
                            </span>
                          ) : null}
                          <span className="premium-price text-6xl font-black leading-none tracking-tight">
                            US${offer.priceUsd}
                          </span>
                          <span className="pb-1.5 text-sm text-muted">
                            {t("perMonth")}
                          </span>
                        </div>
                        <p className="mt-1 text-xs text-muted">
                          {t("monthly")}
                        </p>
                      </div>

                      {offer.launch ? (
                        <div className="mt-5 space-y-3 rounded-2xl border border-border-strong bg-surface/60 p-3.5">
                          <p className="text-xs font-semibold text-text">
                            {t("endsIn")}
                          </p>
                          <Countdown endsAt={offer.endsAt} now={now} />
                          <div>
                            <div className="flex items-baseline justify-between text-xs">
                              <span className="font-semibold text-text">
                                {t("slotsLeft", {
                                  left: offer.slotsLeft,
                                  total: PREMIUM.launchSlots,
                                })}
                              </span>
                              <span className="text-muted">
                                {t("slotsAt", { price: PREMIUM.launchUsd })}
                              </span>
                            </div>
                            <div className="mt-1.5 h-2 overflow-hidden rounded-full bg-surface-2">
                              <div
                                className="h-full rounded-full bg-gradient-to-r from-[#ff3d81] via-[#ffb648] to-[#34e39a]"
                                style={{
                                  width: `${(offer.slotsLeft / PREMIUM.launchSlots) * 100}%`,
                                }}
                              />
                            </div>
                          </div>
                          <p className="text-[11px] leading-snug text-muted">
                            {t("keepPrice", {
                              price: PREMIUM.launchUsd,
                              regular: PREMIUM.regularUsd,
                            })}
                          </p>
                        </div>
                      ) : null}

                      <ul className="mt-5 space-y-3.5">
                        {FEATURES.map((f) => (
                          <Feature key={f.key} f={f} t={t} />
                        ))}
                      </ul>

                      <button
                        type="button"
                        onClick={() => setStep("form")}
                        className="premium-cta mt-6 w-full rounded-xl py-3.5 text-base font-extrabold text-black transition-transform hover:-translate-y-px active:translate-y-0"
                      >
                        {t("start")}
                      </button>
                      <p className="mt-3 flex items-center justify-center gap-1.5 text-[11px] text-muted">
                        <QrCode className="size-3.5" aria-hidden="true" />{" "}
                        {t("payNote")}
                      </p>
                    </>
                  ) : null}

                  {step === "form" ? (
                    <form
                      className="mt-5"
                      onSubmit={(e) => {
                        e.preventDefault();
                        setTouched(true);
                        if (valid && agree && !paying) void pay(valid);
                      }}
                    >
                      <label
                        htmlFor={inputId}
                        className="text-sm font-semibold text-text"
                      >
                        {t("userLabel")}
                      </label>
                      <div className="mt-1.5 flex items-center rounded-xl border border-border-strong bg-surface-2/70 focus-within:border-[#9b8cff]">
                        <span className="pl-3 text-muted">@</span>
                        <input
                          id={inputId}
                          value={user}
                          onChange={(e) => setUser(e.target.value)}
                          onBlur={() => setTouched(true)}
                          autoComplete="off"
                          autoCapitalize="none"
                          spellCheck={false}
                          placeholder={t("userPlaceholder")}
                          aria-describedby={helpId}
                          aria-invalid={touched && !valid}
                          className="w-full bg-transparent px-1.5 py-3 text-base text-text outline-none placeholder:text-muted/60"
                        />
                      </div>
                      <p
                        id={helpId}
                        className={`mt-1.5 text-xs ${touched && !valid ? "text-down" : "text-muted"}`}
                      >
                        {touched && !valid ? t("userInvalid") : t("userHelp")}
                      </p>

                      <label className="mt-4 flex cursor-pointer items-start gap-2.5 text-xs text-muted">
                        <input
                          type="checkbox"
                          checked={agree}
                          onChange={(e) => setAgree(e.target.checked)}
                          className="mt-0.5 size-4 accent-[#9b8cff]"
                        />
                        <span>
                          {t.rich("agree", {
                            terms: (chunks) => (
                              <a
                                href={`/${locale}/terms/`}
                                target="_blank"
                                rel="noopener"
                                className="text-text underline underline-offset-2"
                              >
                                {chunks}
                              </a>
                            ),
                          })}
                        </span>
                      </label>

                      <div className="mt-5 rounded-xl border border-border bg-surface/50 px-3 py-2.5 text-sm">
                        <div className="flex justify-between">
                          <span className="text-muted">{t("summary")}</span>
                          <span className="font-bold text-text">
                            US${offer.priceUsd} {t("perMonth")}
                          </span>
                        </div>
                      </div>

                      <button
                        type="submit"
                        disabled={!valid || !agree || paying}
                        className="premium-cta mt-4 flex w-full items-center justify-center gap-2 rounded-xl py-4 text-lg font-black text-black transition-transform enabled:hover:-translate-y-px disabled:cursor-not-allowed disabled:opacity-50"
                      >
                        <Lock className="size-5" aria-hidden="true" />{" "}
                        {paying ? t("paying") : t("pay", { price: offer.priceUsd })}
                      </button>
                      {payError ? (
                        <p role="alert" className="mt-2.5 text-center text-xs text-down">
                          {t("payError")}
                        </p>
                      ) : null}
                      <p className="mt-2.5 text-center text-[11px] text-muted">
                        {t("payNote")}
                      </p>
                      <button
                        type="button"
                        onClick={() => setStep("offer")}
                        className="mt-3 w-full text-center text-xs text-muted underline-offset-2 hover:text-text hover:underline"
                      >
                        {t("back")}
                      </button>
                    </form>
                  ) : null}

                  {step === "soon" ? (
                    <div className="mt-6 rounded-2xl border border-border-strong bg-surface/60 p-5 text-center">
                      <Send
                        className="mx-auto size-8 text-[#9b8cff]"
                        aria-hidden="true"
                      />
                      <p className="mt-3 font-bold text-text">
                        {t("soonTitle")}
                      </p>
                      <p className="mt-1.5 text-sm text-muted">
                        {t("soonText")}
                      </p>
                      <button
                        type="button"
                        onClick={close}
                        className="mt-4 rounded-lg border border-border-strong px-4 py-2 text-sm font-semibold text-text hover:bg-surface-2"
                      >
                        {t("close")}
                      </button>
                    </div>
                  ) : null}

                  <p className="mt-5 text-center text-[11px] leading-snug text-muted/80">
                    {t("disclaimer")}
                  </p>
                </div>
              </div>
            </div>,
            document.body,
          )
        : null}
    </>
  );
}
