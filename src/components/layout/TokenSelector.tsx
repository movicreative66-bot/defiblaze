"use client";

import { Check, ChevronDown } from "lucide-react";
import { useTranslations } from "next-intl";
import { useEffect, useId, useRef, useState } from "react";
import { Link } from "@/i18n/navigation";
import { TokenBadge } from "../ui/TokenBadge";

export interface TokenOption {
  id: string;
  symbol: string;
  name: string;
  color: string;
  logo?: string;
}

export function TokenSelector({ current, tokens }: { current: string; tokens: TokenOption[] }) {
  const t = useTranslations("header");
  const [open, setOpen] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  const menuId = useId();
  const active = tokens.find((tk) => tk.id === current) ?? tokens[0];

  useEffect(() => {
    if (!open) return;
    const onDown = (e: PointerEvent) => {
      if (root.current && !root.current.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    document.addEventListener("pointerdown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("pointerdown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  return (
    <div ref={root} className="relative">
      <button
        type="button"
        aria-haspopup="true"
        aria-expanded={open}
        aria-controls={menuId}
        aria-label={`${t("tokenSelector")}: ${active.symbol}`}
        onClick={() => setOpen((o) => !o)}
        className="flex h-9 items-center gap-2 rounded-lg border border-border bg-surface px-2 pr-2.5 text-sm hover:bg-surface-2"
      >
        <TokenBadge symbol={active.symbol} color={active.color} logo={active.logo} size={22} />
        <span className="font-medium">{active.symbol}</span>
        <ChevronDown className={`size-4 text-muted transition-transform ${open ? "rotate-180" : ""}`} aria-hidden="true" />
      </button>
      {open ? (
        <div
          id={menuId}
          className="absolute left-0 top-11 z-50 w-60 rounded-xl border border-border-strong bg-surface-2 p-1.5 shadow-2xl shadow-black/60"
        >
          <ul>
            {tokens.map((tk) => (
              <li key={tk.id}>
                <Link
                  href={`/${tk.id}`}
                  onClick={() => setOpen(false)}
                  aria-current={tk.id === current ? "page" : undefined}
                  className="flex items-center gap-2.5 rounded-lg px-2.5 py-2 text-sm hover:bg-surface"
                >
                  <TokenBadge symbol={tk.symbol} color={tk.color} logo={tk.logo} size={24} />
                  <span className="font-medium">{tk.symbol}</span>
                  <span className="truncate text-muted">{tk.name}</span>
                  {tk.id === current ? <Check className="ml-auto size-4 text-blaze-2" aria-hidden="true" /> : null}
                </Link>
              </li>
            ))}
            <li
              className="mt-1 flex items-center justify-between gap-2 rounded-lg border-t border-border px-2.5 py-2 text-sm text-muted"
            >
              <span>{t("moreTokens")}</span>
              <span className="rounded-full border border-border px-2 py-0.5 text-[11px]">{t("comingSoon")}</span>
            </li>
          </ul>
        </div>
      ) : null}
    </div>
  );
}
