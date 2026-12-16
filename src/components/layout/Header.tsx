import { Fish, Radar as RadarIcon, Scale } from "lucide-react";
import { getTranslations } from "next-intl/server";
import { Link } from "@/i18n/navigation";
import type { Meta } from "@/lib/schemas";
import { DEFAULT_TOKEN_ID, enabledTokens } from "@/tokens";
import { Logo } from "../brand/Logo";
import { PREMIUM_ENABLED } from "@/lib/premium-flag";
import { LocaleSwitcher } from "./LocaleSwitcher";
import { PremiumButton } from "./PremiumButton";
import { PriceStrip } from "./PriceStrip";
import { TokenSelector } from "./TokenSelector";
import { UpdatedBadge } from "./UpdatedBadge";

export async function Header({ tokenId = DEFAULT_TOKEN_ID, meta }: { tokenId?: string; meta?: Meta }) {
  const t = await getTranslations("header");
  const tokens = enabledTokens().map((tk) => ({ id: tk.id, symbol: tk.symbol, name: tk.name, color: tk.brandColor, logo: tk.logo }));

  return (
    <header className="sticky top-0 z-40 border-b border-border bg-bg/80 backdrop-blur-md supports-[backdrop-filter]:bg-bg/65">
      <div className="mx-auto flex h-16 max-w-[1440px] items-center gap-1.5 px-3 sm:gap-3 sm:px-6">
        <Link href="/" aria-label={t("home")} className="mr-1 shrink-0 rounded-md">
          <Logo idSuffix="header" />
        </Link>
        <TokenSelector current={tokenId} tokens={tokens} />
        <div className="ml-auto flex items-center gap-1 sm:gap-2">
          {PREMIUM_ENABLED ? <PremiumButton /> : null}
          {/* Whales pill: the same ring in deep-sea blue. */}
          <Link
            href="/whales"
            aria-label={t("whales")}
            className="group relative rounded-full p-px transition-[box-shadow,transform] duration-300 hover:-translate-y-px hover:shadow-[0_0_22px_-4px_rgba(56,189,248,0.55)] focus-visible:outline-none focus-visible:shadow-[0_0_0_2px_rgba(56,189,248,0.6)]"
            style={{ background: "linear-gradient(135deg, #38bdf8, var(--accent-violet))" }}
          >
            <span className="flex items-center gap-2 rounded-full bg-bg/90 px-1.5 py-1.5 min-[380px]:px-2 text-[13px] font-semibold tracking-[0.01em] text-text transition-colors duration-300 group-hover:bg-bg/70 sm:px-3.5">
              <Fish className="size-4 text-sky-300 transition-transform duration-500 group-hover:-translate-y-0.5 group-hover:rotate-[-8deg]" aria-hidden="true" />
              <span className="hidden sm:inline">{t("whales")}</span>
            </span>
          </Link>
          {/* Radar pill: same gradient ring as Compare, in the radar's own violet→teal (crypto→stocks), with a live dot. */}
          <Link
            href="/radar"
            aria-label={t("opportunities")}
            className="group relative rounded-full p-px transition-[box-shadow,transform] duration-300 hover:-translate-y-px hover:shadow-[0_0_22px_-4px_rgba(45,212,191,0.55)] focus-visible:outline-none focus-visible:shadow-[0_0_0_2px_rgba(45,212,191,0.6)]"
            style={{ background: "linear-gradient(135deg, var(--accent-violet), #2dd4bf)" }}
          >
            <span className="flex items-center gap-2 rounded-full bg-bg/90 px-1.5 py-1.5 min-[380px]:px-2 text-[13px] font-semibold tracking-[0.01em] text-text transition-colors duration-300 group-hover:bg-bg/70 sm:px-3.5">
              <RadarIcon className="size-4 text-teal-300 transition-transform duration-700 group-hover:rotate-[360deg]" aria-hidden="true" />
              <span className="hidden sm:inline">{t("opportunities")}</span>
              <span aria-hidden="true" className="relative hidden size-2 sm:inline-flex">
                <span className="absolute inline-flex size-full animate-ping rounded-full bg-teal-300/60 motion-reduce:animate-none" />
                <span className="relative inline-flex size-2 rounded-full bg-teal-300" />
              </span>
            </span>
          </Link>
          {/* Gradient-ring pill: 1px of the theme's blaze gradient around a dark core, glowing on hover. */}
          <Link
            href="/compare"
            aria-label={t("compare")}
            className="group relative mr-1 rounded-full p-px transition-[box-shadow,transform] duration-300 hover:-translate-y-px hover:shadow-[0_0_22px_-4px_var(--blaze-shadow)] focus-visible:outline-none focus-visible:shadow-[0_0_0_2px_var(--blaze-shadow)]"
            style={{ background: "var(--blaze-gradient)" }}
          >
            <span className="flex items-center gap-2 rounded-full bg-bg/90 px-1.5 py-1.5 min-[380px]:px-2 text-[13px] font-semibold tracking-[0.01em] text-text transition-colors duration-300 group-hover:bg-bg/70 sm:px-3.5">
              <Scale className="size-4 text-blaze-3 transition-transform duration-300 group-hover:rotate-[-8deg]" aria-hidden="true" />
              <span className="hidden sm:inline">{t("compare")}</span>
              <span aria-hidden="true" className="hidden translate-x-0 text-muted transition-transform duration-300 group-hover:translate-x-0.5 group-hover:text-text sm:inline">
                →
              </span>
            </span>
          </Link>
          {meta ? <UpdatedBadge updatedAt={meta.updatedAt} /> : null}
          <LocaleSwitcher />
        </div>
      </div>
      <PriceStrip current={tokenId} />
    </header>
  );
}
