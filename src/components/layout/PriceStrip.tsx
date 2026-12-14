import { getLocale, getTranslations } from "next-intl/server";
import { Link } from "@/i18n/navigation";
import { tokenColor } from "@/components/opportunities/tokenColor";
import { loadMarket, loadStockOpportunities } from "@/lib/data";
import { formatPct, formatUsd } from "@/lib/format";
import { enabledTokens } from "@/tokens";
import { TokenBadge } from "../ui/TokenBadge";

/** Well-known stocks shown after the tokens (price of their tokenized version, from the radar's data). */
const STRIP_STOCKS = ["NVDA", "AAPL", "MSFT", "GOOGL", "AMZN", "META", "TSLA"];

interface StripItem {
  id: string;
  href: string;
  symbol: string;
  logo: string | undefined;
  color: string;
  price: number;
  change: number | null;
  stock: boolean;
}

/**
 * Row of small cards under the header: every token on the site with its logo, price and 24 h
 * change (from each token's market.json, refreshed by the data workflow), then a few well-known
 * stocks (teal accent, linking to the radar). Scrolls sideways on narrow screens; the current token
 * is highlighted.
 */
export async function PriceStrip({ current }: { current?: string }) {
  const locale = await getLocale();
  const t = await getTranslations("header");
  const tokens: StripItem[] = enabledTokens().flatMap((tk) => {
    const m = loadMarket(tk.id);
    return m
      ? [{ id: tk.id, href: `/${tk.id}`, symbol: tk.symbol, logo: tk.logo, color: tk.brandColor, price: m.price, change: m.priceChange24hPct, stock: false }]
      : [];
  });
  const stockData = new Map((loadStockOpportunities()?.data.items ?? []).map((i) => [i.id, i]));
  const stocks: StripItem[] = STRIP_STOCKS.flatMap((ticker) => {
    const s = stockData.get(ticker);
    return s
      ? [{ id: `stock-${ticker}`, href: "/radar#stocks", symbol: ticker, logo: s.logo ?? undefined, color: tokenColor(ticker), price: s.price, change: s.change24hPct, stock: true }]
      : [];
  });
  const items = [...tokens, ...stocks];
  if (items.length === 0) return null;

  const card = (it: StripItem, key: string, hidden: boolean) => {
    const ch = it.change;
    const up = ch !== null && ch >= 0;
    const active = it.id === current;
    return (
      <li key={key} className="shrink-0">
        <Link
          href={it.href}
          tabIndex={hidden ? -1 : undefined}
          aria-current={active && !hidden ? "page" : undefined}
          title={it.stock ? t("stockTitle") : undefined}
          className={`flex items-center gap-2 rounded-lg border px-2.5 py-1.5 text-[12.5px] transition-colors ${
            active
              ? "border-border-strong bg-surface-2"
              : it.stock
                ? "border-teal-400/25 bg-teal-400/[0.05] hover:bg-teal-400/10"
                : "border-border bg-surface/60 hover:bg-surface-2"
          }`}
        >
          <TokenBadge symbol={it.symbol} color={it.color} logo={it.logo} size={18} />
          <span className="font-semibold text-text">{it.symbol}</span>
          <span className="num text-text/85">{formatUsd(it.price, locale, it.price < 1 ? 4 : 2)}</span>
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
      {/* About 3 s per card, as when the strip had only the 10 tokens (20 cards in 60 s). */}
      <div className="ticker-track flex w-max gap-2 py-2" style={{ ["--ticker-duration" as string]: `${group.length * 3}s` }}>
        <ul className="flex shrink-0 gap-2">{group.map((x, i) => card(x, `a${i}`, i >= items.length))}</ul>
        <ul className="flex shrink-0 gap-2" aria-hidden="true">
          {group.map((x, i) => card(x, `b${i}`, true))}
        </ul>
      </div>
    </nav>
  );
}