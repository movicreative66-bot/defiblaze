import { getTranslations } from "next-intl/server";
import { Link } from "@/i18n/navigation";
import type { Meta } from "@/lib/schemas";
import { DEFAULT_TOKEN_ID, enabledTokens } from "@/tokens";
import { Logo } from "../brand/Logo";
import { LocaleSwitcher } from "./LocaleSwitcher";
import { PriceStrip } from "./PriceStrip";
import { TokenSelector } from "./TokenSelector";
import { UpdatedBadge } from "./UpdatedBadge";

export async function Header({ tokenId = DEFAULT_TOKEN_ID, meta }: { tokenId?: string; meta?: Meta }) {
  const t = await getTranslations("header");
  const tokens = enabledTokens().map((tk) => ({ id: tk.id, symbol: tk.symbol, name: tk.name, color: tk.brandColor, logo: tk.logo }));

  return (
    <header className="sticky top-0 z-40 border-b border-border bg-bg/80 backdrop-blur-md supports-[backdrop-filter]:bg-bg/65">
      <div className="mx-auto flex h-16 max-w-[1440px] items-center gap-2 px-4 sm:gap-3 sm:px-6">
        <Link href={`/${tokenId}`} aria-label={t("home")} className="mr-1 shrink-0 rounded-md">
          <Logo idSuffix="header" />
        </Link>
        <TokenSelector current={tokenId} tokens={tokens} />
        <div className="ml-auto flex items-center gap-1 sm:gap-2">
          {meta ? <UpdatedBadge updatedAt={meta.updatedAt} /> : null}
          <LocaleSwitcher />
        </div>
      </div>
      <PriceStrip current={tokenId} />
    </header>
  );
}
