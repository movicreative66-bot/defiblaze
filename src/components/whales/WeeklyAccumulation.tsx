/**
 * "What whales accumulated this week": the whale wallets that received the most (net, non-stablecoin) in moves of
 * $1M or more over the last 7 days, and the coins they gathered, in dollars and in tokens. Each list can be
 * downloaded as CSV. Server component; numbers are formatted here.
 */
import { ArrowDownLeft, Coins, TrendingUp } from "lucide-react";
import { getTranslations } from "next-intl/server";
import type { AppLocale } from "@/i18n/routing";
import { formatDateTimeUtc, formatNumber, formatUsdCompact } from "@/lib/format";
import type { Weekly } from "@/lib/whales-weekly";
import { AssetIcon } from "./AssetIcon";
import { CsvButton } from "./CsvButton";
import { CHAIN_META, shortAddress } from "./whaleUi";

const WALLET_ROWS = 10;
const COIN_ROWS = 8;

/** Token amounts: whole units from 1,000, otherwise up to 2 decimals. */
const tokens = (v: number, locale: string) => formatNumber(v, locale, Math.abs(v) >= 1000 ? 0 : 2);

export async function WeeklyAccumulation({ weekly, locale }: { weekly: Weekly; locale: AppLocale }) {
  const t = await getTranslations("whales.weekly");
  const usd = (v: number) => formatUsdCompact(v, locale);
  const day = (iso: string) => formatDateTimeUtc(iso, locale).split(",")[0];
  const wallets = weekly.wallets.slice(0, WALLET_ROWS);
  const coins = weekly.coins.slice(0, COIN_ROWS);
  const total = weekly.wallets.reduce((s, w) => s + w.usd, 0);
  const maxCoin = Math.max(1, ...coins.map((c) => c.usd));
  const range = weekly.from && weekly.to ? t("range", { from: day(weekly.from), to: day(weekly.to) }) : null;

  const walletCsv: (string | number)[][] = [
    ["rank", "chain", "wallet", "accumulated_usd", "from_exchanges_usd", "asset", "amount", "asset_usd"],
    ...weekly.wallets.flatMap((w, i) => w.assets.map((a) => [i + 1, CHAIN_META[w.chain].name, w.address, Math.round(w.usd), Math.round(w.fromExchangeUsd), a.asset, a.amount, Math.round(a.usd)])),
  ];
  const coinCsv: (string | number)[][] = [["asset", "amount", "usd", "wallets"], ...weekly.coins.map((c) => [c.asset, c.amount, Math.round(c.usd), c.wallets])];

  return (
    <section id="weekly" className="panel relative mt-6 scroll-mt-28 overflow-hidden p-5 sm:p-7" aria-labelledby="weekly-title">
      <span className="whale-glow whale-glow-b" aria-hidden="true" />
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="flex items-center gap-2 text-[11px] font-semibold uppercase tracking-[0.16em] text-muted">
            <TrendingUp className="size-3.5 text-emerald-300" aria-hidden="true" />
            {t("eyebrow")}
          </p>
          <h2 id="weekly-title" className="mt-1.5 text-[24px] font-semibold tracking-tight sm:text-[28px]">
            {t("title")}
          </h2>
          <p className="mt-1 max-w-[720px] text-[13px] leading-relaxed text-muted">
            {t("note")} {range ? <span className="text-[var(--body-strong)]">{range}</span> : null}
          </p>
        </div>
      </div>

      {weekly.wallets.length ? (
        <>
          {/* Summary in three numbers. */}
          <dl className="mt-5 grid grid-cols-3 gap-2 sm:gap-2.5">
            <div className="rounded-2xl border border-emerald-400/25 bg-emerald-400/[0.07] px-3 py-2.5 sm:px-4 sm:py-3">
              <dt className="text-[11px] leading-snug text-muted sm:text-[12px]">{t("sumTotal")}</dt>
              <dd className="mt-0.5 text-[17px] font-semibold sm:text-[26px] tabular-nums text-emerald-200">{usd(total)}</dd>
            </div>
            <div className="rounded-2xl border border-border bg-bg/45 px-3 py-2.5 sm:px-4 sm:py-3">
              <dt className="text-[11px] leading-snug text-muted sm:text-[12px]">{t("sumWallets")}</dt>
              <dd className="mt-0.5 text-[17px] font-semibold sm:text-[26px] tabular-nums text-text">{formatNumber(weekly.wallets.length, locale)}</dd>
            </div>
            <div className="rounded-2xl border border-border bg-bg/45 px-3 py-2.5 sm:px-4 sm:py-3">
              <dt className="text-[11px] leading-snug text-muted sm:text-[12px]">{t(weekly.stablesUsd >= 0 ? "sumStablesIn" : "sumStablesOut")}</dt>
              <dd className="mt-0.5 text-[17px] font-semibold sm:text-[26px] tabular-nums text-[var(--body-strong)]">{usd(Math.abs(weekly.stablesUsd))}</dd>
            </div>
          </dl>

          <div className="mt-5 grid gap-4 xl:grid-cols-[minmax(0,1.35fr)_minmax(0,1fr)]">
            {/* Box 1: the whales that accumulated the most. */}
            <div className="rounded-2xl border border-border bg-bg/40 p-4 sm:p-5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="text-[16px] font-semibold">{t("walletsTitle")}</h3>
                <CsvButton rows={walletCsv} file="defiblaze-whales-week.csv" label={t("csv")} />
              </div>
              <ol className="mt-3 space-y-2">
                {wallets.map((w, i) => (
                  <li key={`${w.chain}:${w.address}`} className="whale-card grid grid-cols-[28px_minmax(0,1fr)] items-start sm:grid-cols-[28px_minmax(0,1fr)_auto] gap-x-3 gap-y-2 rounded-xl border border-border bg-surface/50 px-3 py-3">
                    <span className="mt-0.5 inline-flex size-7 items-center justify-center rounded-full bg-surface-2 text-[12px] font-semibold tabular-nums text-muted">{i + 1}</span>
                    <div className="min-w-0">
                      <a href={CHAIN_META[w.chain].address + w.address} target="_blank" rel="noopener noreferrer nofollow" className="inline-flex items-center gap-2 hover:text-text" title={w.address}>
                        <span className="inline-block size-2 rounded-full" style={{ background: CHAIN_META[w.chain].color }} aria-hidden="true" />
                        <span className="font-mono text-[12.5px] text-[var(--body-strong)]">{shortAddress(w.address)}</span>
                        <span className="hidden text-[11.5px] text-muted sm:inline">{CHAIN_META[w.chain].name}</span>
                      </a>
                      <ul className="mt-2 flex flex-wrap gap-1.5">
                        {w.assets.slice(0, 3).map((a) => (
                          <li key={a.asset} className="inline-flex items-center gap-1.5 rounded-full bg-surface-2 py-0.5 pl-0.5 pr-2.5 text-[12.5px]">
                            <AssetIcon asset={a.asset} size={18} />
                            <span className="font-semibold tabular-nums text-text">+{tokens(a.amount, locale)}</span>
                            <span className="text-[var(--body-strong)]">{a.asset}</span>
                          </li>
                        ))}
                      </ul>
                    </div>
                    <div className="col-start-2 flex flex-wrap items-baseline gap-x-2 sm:col-start-auto sm:block sm:text-right">
                      <p className="text-[18px] font-semibold tabular-nums text-emerald-200">+{usd(w.usd)}</p>
                      {w.fromExchangeUsd > 0 ? (
                        <p className="mt-0.5 inline-flex items-center gap-1 text-[11.5px] text-muted">
                          <ArrowDownLeft className="size-3" aria-hidden="true" />
                          {t("fromExchanges", { value: usd(w.fromExchangeUsd) })}
                        </p>
                      ) : null}
                    </div>
                  </li>
                ))}
              </ol>
            </div>

            {/* Box 2: the coins they gathered. */}
            <div className="rounded-2xl border border-border bg-bg/40 p-4 sm:p-5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="flex items-center gap-2 text-[16px] font-semibold">
                  <Coins className="size-4 text-amber-300" aria-hidden="true" />
                  {t("coinsTitle")}
                </h3>
                <CsvButton rows={coinCsv} file="defiblaze-coins-week.csv" label={t("csv")} />
              </div>
              <p className="mt-1 text-[12px] text-muted">{t("coinsNote")}</p>
              {coins.length ? (
                <ul className="mt-3 space-y-2">
                  {coins.map((c) => (
                    <li key={c.asset} className="whale-card rounded-xl border border-border bg-surface/50 px-3 py-3">
                      <div className="flex items-center gap-3">
                        <AssetIcon asset={c.asset} size={34} />
                        <div className="min-w-0 flex-1">
                          <p className="text-[15px] font-semibold text-text">{c.asset}</p>
                          <p className="text-[12px] text-muted">{t("coinWallets", { count: c.wallets })}</p>
                        </div>
                        <div className="text-right">
                          <p className="text-[17px] font-semibold tabular-nums text-emerald-200">+{usd(c.usd)}</p>
                          <p className="text-[12.5px] tabular-nums text-[var(--body-strong)]">
                            +{tokens(c.amount, locale)} {c.asset}
                          </p>
                        </div>
                      </div>
                      <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-surface-2" aria-hidden="true">
                        <span className="whale-bar-x block h-full rounded-full bg-gradient-to-r from-emerald-400/70 to-sky-400/70" style={{ width: `${(c.usd / maxCoin) * 100}%` }} />
                      </div>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="mt-3 text-[13px] text-muted">{t("coinsNone")}</p>
              )}
            </div>
          </div>
          <p className="mt-4 text-[11.5px] leading-relaxed text-muted">{t("footnote")}</p>
        </>
      ) : (
        <p className="mt-4 text-[14px] text-muted">{t("empty")}</p>
      )}
    </section>
  );
}
