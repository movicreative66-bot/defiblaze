"use client";

import { Building2, Check, Coins, Flame, Search, X } from "lucide-react";
import { useTranslations } from "next-intl";
import { useId, useMemo, useState } from "react";
import { TokenBadge } from "@/components/ui/TokenBadge";
import { STATUS_STYLE } from "./statusStyle";

/** One searchable row, built on the server (texts already translated and formatted). */
export interface SearchEntry {
  key: string;
  /** Radar page of the asset (null for the ones left out of the analysis). */
  href: string | null;
  market: "crypto" | "stocks";
  symbol: string;
  name: string;
  detail: string;
  logo: string | null;
  color: string;
  status: "hot" | "near" | "watch" | "none" | null;
  bases: { label: string; on: boolean }[];
  /** What each failing base is missing, or why the asset was left out of the analysis. */
  reasons: string[];
  notes: string[];
  excluded: string | null;
}

const MAX_RESULTS = 6;

/** Lowercase without accents, so "acción" finds "accion". */
function fold(s: string): string {
  return s.normalize("NFD").replace(/\p{Diacritic}/gu, "").toLowerCase();
}

/** Search box for the radar: any analyzed token or stock, with its four bases and what it lacks. */
/** `hero`: the large version at the top of the Radar page (no panel of its own). */
export function RadarSearch({ entries, hero = false }: { entries: SearchEntry[]; hero?: boolean }) {
  const t = useTranslations("opportunities.search");
  const ts = useTranslations("opportunities.status");
  const [query, setQuery] = useState("");
  const inputId = useId();
  const q = fold(query.trim());

  const results = useMemo(() => {
    if (!q) return [];
    const scored = entries
      .map((e) => {
        const sym = fold(e.symbol);
        const name = fold(e.name);
        const rank = sym === q ? 0 : sym.startsWith(q) ? 1 : name.startsWith(q) ? 2 : sym.includes(q) || name.includes(q) ? 3 : -1;
        return { e, rank };
      })
      .filter((x) => x.rank >= 0)
      .sort((a, b) => a.rank - b.rank || a.e.symbol.localeCompare(b.e.symbol));
    return scored.slice(0, MAX_RESULTS).map((x) => x.e);
  }, [entries, q]);

  return (
    <section className={hero ? "relative mt-6" : "panel mt-6 p-4 sm:p-5"} aria-labelledby={`${inputId}-title`}>
      <h2 id={`${inputId}-title`} className={hero ? "text-[13px] font-semibold uppercase tracking-[0.14em] text-muted" : "text-[15px] font-semibold text-text"}>
        {t("title")}
      </h2>
      {hero ? null : <p className="mt-1 text-[12.5px] text-muted">{t("note", { count: entries.length })}</p>}
      <div className={hero ? "radar-search-wrap relative mt-2.5" : "relative mt-3"}>
        <Search className={`pointer-events-none absolute top-1/2 z-10 -translate-y-1/2 text-muted ${hero ? "left-4 size-5" : "left-3 size-4"}`} aria-hidden="true" />
        <label htmlFor={inputId} className="sr-only">
          {t("label")}
        </label>
        <input
          id={inputId}
          type="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder={t("placeholder")}
          autoComplete="off"
          spellCheck={false}
          className={
            hero
              ? "radar-search relative w-full rounded-2xl border border-border-strong bg-bg/70 py-4 pl-12 pr-11 text-[16px] text-text backdrop-blur placeholder:text-muted/70 focus:border-[var(--accent-violet)]/70 focus:outline-none focus:ring-4 focus:ring-[var(--accent-violet)]/20"
              : "radar-search w-full rounded-xl border border-border bg-surface-2/60 py-2.5 pl-9 pr-9 text-[14px] text-text placeholder:text-muted/70 focus:border-[var(--accent-violet)]/60 focus:outline-none focus:ring-2 focus:ring-[var(--accent-violet)]/30"
          }
        />
        {query ? (
          <button
            type="button"
            onClick={() => setQuery("")}
            className={`absolute top-1/2 z-10 -translate-y-1/2 rounded-md p-1 text-muted hover:text-text ${hero ? "right-3" : "right-2"}`}
            aria-label={t("clear")}
          >
            <X className="size-4" aria-hidden="true" />
          </button>
        ) : null}
      </div>

      <div aria-live="polite">
        {q && results.length === 0 ? <p className="mt-3 text-[13px] text-muted">{t("empty", { query: query.trim() })}</p> : null}
        {results.length ? (
          <ul className={`mt-3 grid gap-2 ${hero ? "sm:grid-cols-2 lg:grid-cols-1 xl:grid-cols-2" : "lg:grid-cols-2"}`}>
            {results.map((e) => {
              const stock = e.market === "stocks";
              return (
                <li
                  key={e.key}
                  className={`rounded-xl border p-3.5 ${stock ? "border-teal-400/25 bg-teal-400/[0.04]" : "border-[var(--accent-violet)]/25 bg-[var(--accent-violet)]/[0.05]"}`}
                >
                  <div className="flex items-center gap-3">
                    <TokenBadge symbol={e.symbol} color={e.color} logo={e.logo ?? undefined} size={30} />
                    <div className="min-w-0 flex-1">
                      <p className="flex items-center gap-1.5 truncate text-[14px] font-semibold text-text">
                        {e.href ? (
                          <a href={e.href} className="hover:underline">
                            {e.symbol}
                          </a>
                        ) : (
                          e.symbol
                        )}
                        {stock ? <Building2 className="size-3.5 text-teal-300" aria-hidden="true" /> : <Coins className="size-3.5 text-[var(--accent-violet)]" aria-hidden="true" />}
                      </p>
                      <p className="truncate text-[11.5px] text-muted">
                        {e.name} · {e.detail}
                      </p>
                    </div>
                    {e.status ? (
                      <span className={`inline-flex shrink-0 items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-semibold ${STATUS_STYLE[e.status]}`}>
                        {e.status === "hot" ? <Flame className="size-3" aria-hidden="true" /> : null}
                        {ts(e.status)}
                      </span>
                    ) : (
                      <span className="shrink-0 rounded-full bg-surface-2 px-2 py-0.5 text-[11px] font-semibold text-muted ring-1 ring-border">{t("excluded")}</span>
                    )}
                  </div>
                  {e.bases.length ? (
                    <ul className="mt-2.5 grid grid-cols-4 gap-1" aria-label={t("basesLabel")}>
                      {e.bases.map((b) => (
                        <li
                          key={b.label}
                          className={`flex items-center justify-center gap-1 rounded-md px-1 py-1 text-[10.5px] font-medium ${
                            b.on
                              ? stock
                                ? "bg-teal-400/15 text-text ring-1 ring-teal-400/40"
                                : "bg-[var(--accent-violet)]/20 text-text ring-1 ring-[var(--accent-violet)]/40"
                              : "border border-dashed border-border text-muted/70"
                          }`}
                        >
                          {b.on ? <Check className={`size-3 shrink-0 ${stock ? "text-teal-300" : "text-[var(--accent-violet)]"}`} aria-hidden="true" /> : <X className="size-3 shrink-0" aria-hidden="true" />}
                          <span className="truncate">{b.label}</span>
                          <span className="sr-only">{b.on ? t("yes") : t("no")}</span>
                        </li>
                      ))}
                    </ul>
                  ) : null}
                  {e.notes.map((n) => (
                    <p key={n} className="mt-2 text-[11.5px] leading-snug text-muted">
                      <Check className="mr-1 inline size-3 text-emerald-300" aria-hidden="true" />
                      {n}
                    </p>
                  ))}
                  {e.excluded ? (
                    <p className="mt-2 text-[12px] leading-snug text-muted">
                      <span className="font-medium text-amber-200/90">{t("excludedPrefix")}</span> {e.excluded}
                    </p>
                  ) : e.reasons.length ? (
                    <ul className="mt-2 space-y-0.5 text-[12px] leading-snug text-muted">
                      {e.reasons.map((r) => (
                        <li key={r}>
                          <span className="font-medium text-amber-200/90">{t("missingPrefix")}</span> {r}
                        </li>
                      ))}
                    </ul>
                  ) : (
                    <p className="mt-2 text-[12px] font-medium text-emerald-200">{t("allBases")}</p>
                  )}
                </li>
              );
            })}
          </ul>
        ) : null}
      </div>
    </section>
  );
}
