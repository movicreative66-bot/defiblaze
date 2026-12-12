import { getLocale, getTranslations } from "next-intl/server";
import { Link } from "@/i18n/navigation";
import { loadMarket } from "@/lib/data";
import { formatPct, formatUsd } from "@/lib/format";
import { enabledTokens } from "@/tokens";
import { TokenBadge } from "../ui/TokenBadge";

/**
 * Row of small cards under the header: every token on the site with its logo, price and 24 h
 * change (from each token's market.json, refreshed by the data workflow). Scrolls sideways on
 * narrow screens; the current token is highlighted.
 */
export async function PriceStrip({ current }: { current?: string }) {
  const locale = await getLocale();
  const t = await getTranslations("header");
  const items = enabledTokens()
    .map((tk) => ({ tk, m: loadMarket(tk.id) }))
    .filter((x): x is { tk: (typeof x)["tk"]; m: NonNullable<(typeof x)["m"]> } => x.m !== null);
  if (items.length === 0) return null;

  const card = ({ tk, m }: (typeof items)[number], key: string, hidden: boolean) => {
    const ch = m.priceChange24hPct;
    const up = ch !== null && ch >= 0;
    const active = tk.id === current;
    return (
      <li key={key} className="shrink-0">
        <Link
          href={`/${tk.id}`}
          tabIndex={hidden ? -1 : undefined}
          aria-current={active && !hidden ? "page" : undefined}
          className={`flex items-center gap-2 rounded-lg border px-2.5 py-1.5 text-[12.5px] transition-colors ${
            active ? "border-border-strong bg-surface-2" : "border-border bg-surface/60 hover:bg-surface-2"
          }`}
        >
          <TokenBadge symbol={tk.symbol} color={tk.brandColor} logo={tk.logo} size={18} />
          <span className="font-semibold text-text">{tk.symbol}</span>
          <span className="num text-text/85">{formatUsd(m.price, locale, m.price < 1 ? 4 : 2)}</span>
          {ch !== null ? (
            <span className={`num font-medium ${up ? "text-emerald-400" : "text-rose-400"}`}>
              {up ? "▲" : "▼"} {formatPct(Math.abs(ch), locale, 2)}
            </span>
          ) : null}
        </Link>
      </li>
    );
  };
  // Endless ticker: one group holds the tokens repeated so it is wider than any screen; the group
  // is drawn twice and the track slides by exactly one group (-50%), so the loop has no seam.
  // The copy is hidden from screen readers and keyboard. Hover or focus pauses it; with
  // "reduce motion" it does not move and scrolls by hand instead.
  const repeat = Math.max(2, Math.ceil(14 / items.length));
  const group = Array.from({ length: repeat }, () => items).flat();

  return (
    <nav aria-label={t("prices")} className="ticker border-t border-border/60">
      <div className="ticker-track flex w-max gap-2 py-2">
        <ul className="flex shrink-0 gap-2">{group.map((x, i) => card(x, `a${i}`, i >= items.length))}</ul>
        <ul className="flex shrink-0 gap-2" aria-hidden="true">
          {group.map((x, i) => card(x, `b${i}`, true))}
        </ul>
      </div>
    </nav>
  );
}