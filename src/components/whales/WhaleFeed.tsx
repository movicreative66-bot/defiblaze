"use client";

import { ArrowRight, ExternalLink } from "lucide-react";
import { useTranslations } from "next-intl";
import { useMemo, useState } from "react";
import type { MoveKind, WhaleChain } from "@/lib/whales";
import { AssetIcon } from "./AssetIcon";
import { CHAIN_META, CHAIN_ORDER, KIND_STYLE, shortAddress } from "./whaleUi";

/** One end of a move, already resolved on the server. */
export interface FeedEnd {
  address: string;
  exchange: string | null;
  href: string;
}

/** One move, with its numbers already formatted on the server. */
export interface FeedRow {
  id: string;
  chain: WhaleChain;
  time: string;
  timeLabel: string;
  asset: string;
  amountLabel: string;
  usdLabel: string;
  /** US$50M or more: highlighted in the list. */
  big: boolean;
  kind: MoveKind;
  /** Both ends belong to the same exchange (an internal reshuffle). */
  internal: boolean;
  from: FeedEnd;
  to: FeedEnd;
  txHref: string;
}

const STEP = 25;

function End({ end }: { end: FeedEnd }) {
  return (
    <a href={end.href} target="_blank" rel="noopener noreferrer nofollow" className="min-w-0 truncate rounded-md px-1 py-0.5 hover:bg-surface-2" title={end.address}>
      {end.exchange ? <span className="font-semibold text-text">{end.exchange}</span> : <span className="font-mono text-[12px] text-[var(--body-strong)]">{shortAddress(end.address)}</span>}
    </a>
  );
}

/** Live transactions: the latest moves of $1M or more, filterable by chain and by kind. */
export function WhaleFeed({ rows }: { rows: FeedRow[] }) {
  const t = useTranslations("whales");
  const [chain, setChain] = useState<WhaleChain | "all">("all");
  const [onlyExchanges, setOnlyExchanges] = useState(false);
  const [shown, setShown] = useState(STEP);

  const chains = CHAIN_ORDER.filter((c) => rows.some((r) => r.chain === c));
  const list = useMemo(
    () => rows.filter((r) => (chain === "all" || r.chain === chain) && (!onlyExchanges || r.kind === "exchangeIn" || r.kind === "exchangeOut" || r.kind === "exchangeToExchange")),
    [rows, chain, onlyExchanges],
  );

  const tab = (active: boolean) =>
    `rounded-full border px-3 py-1 text-[12.5px] font-medium transition-colors ${active ? "border-[var(--accent-violet)] bg-[var(--accent-violet)]/15 text-text" : "border-border bg-surface-2/40 text-muted hover:text-text"}`;

  return (
    <div>
      <div className="flex flex-wrap items-center gap-2">
        <div role="tablist" aria-label={t("feed.chainsLabel")} className="flex flex-wrap gap-1.5">
          <button type="button" role="tab" aria-selected={chain === "all"} className={tab(chain === "all")} onClick={() => { setChain("all"); setShown(STEP); }}>
            {t("feed.all")}
          </button>
          {chains.map((c) => (
            <button key={c} type="button" role="tab" aria-selected={chain === c} className={tab(chain === c)} onClick={() => { setChain(c); setShown(STEP); }}>
              <span className="mr-1.5 inline-block size-2 rounded-full" style={{ background: CHAIN_META[c].color }} aria-hidden="true" />
              {CHAIN_META[c].name}
            </button>
          ))}
        </div>
        <label className="ml-auto flex cursor-pointer items-center gap-2 text-[12.5px] text-muted">
          <input type="checkbox" className="accent-[var(--accent-violet)]" checked={onlyExchanges} onChange={(e) => { setOnlyExchanges(e.target.checked); setShown(STEP); }} />
          {t("feed.onlyExchanges")}
        </label>
      </div>

      {list.length ? (
        <ol className="mt-4 divide-y divide-border overflow-hidden rounded-2xl border border-border bg-surface/40 shadow-[0_20px_60px_-40px_rgba(56,189,248,0.5)]">
          {list.slice(0, shown).map((r, i) => (
            <li key={r.id} className={`whale-row grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-3 gap-y-1.5 px-3 py-3 sm:grid-cols-[150px_minmax(0,1fr)_minmax(0,1.3fr)_auto] sm:px-4 ${r.big ? "whale-row-big bg-sky-400/[0.04]" : ""}`}>
              <div className="flex items-center gap-2 text-[12px] text-muted sm:flex-col sm:items-start sm:gap-0.5">
                <span className="inline-flex items-center gap-1.5 font-medium text-[var(--body-strong)]">
                  {i === 0 && chain === "all" && !onlyExchanges ? <span className="whale-new-dot" aria-hidden="true" /> : <span className="inline-block size-2 rounded-full" style={{ background: CHAIN_META[r.chain].color }} aria-hidden="true" />}
                  {CHAIN_META[r.chain].name}
                </span>
                <time dateTime={r.time}>{r.timeLabel}</time>
              </div>
              <div className="col-span-2 row-start-2 flex items-center gap-2.5 sm:col-span-1 sm:row-start-auto">
                <AssetIcon asset={r.asset} size={30} />
                <div className="min-w-0">
                <p className="text-[15px] font-semibold tabular-nums text-text">
                  {r.amountLabel} <span className="text-[var(--body-strong)]">{r.asset}</span>
                </p>
                <p className="text-[12.5px] tabular-nums text-muted">{r.usdLabel}</p>
                </div>
              </div>
              <div className="col-span-2 row-start-3 flex min-w-0 items-center gap-1 text-[13px] sm:col-span-1 sm:row-start-auto">
                <End end={r.from} />
                <ArrowRight className="size-3.5 shrink-0 text-muted" aria-hidden="true" />
                <End end={r.to} />
              </div>
              {/* Phones: the kind label gets its own row under the addresses; wider screens: last column. */}
              <div className="col-span-2 row-start-4 flex items-center justify-between gap-2 sm:col-span-1 sm:row-start-auto sm:justify-end">
                <span className={`whitespace-nowrap rounded-full border px-2 py-0.5 text-[11.5px] font-medium ${KIND_STYLE[r.kind]}`}>{r.internal ? t("kind.internal", { exchange: r.from.exchange ?? "" }) : t(`kind.${r.kind}`)}</span>
                <a href={r.txHref} target="_blank" rel="noopener noreferrer nofollow" aria-label={t("feed.openTx")} className="rounded-md p-1 text-muted hover:bg-surface-2 hover:text-text">
                  <ExternalLink className="size-3.5" aria-hidden="true" />
                </a>
              </div>
            </li>
          ))}
        </ol>
      ) : (
        <p className="panel mt-4 p-5 text-[14px] text-muted">{t("feed.empty")}</p>
      )}
      {list.length > shown ? (
        <button type="button" onClick={() => setShown((n) => n + STEP)} className="mt-3 w-full rounded-xl border border-border bg-surface-2/40 py-2 text-[13px] font-medium text-muted hover:text-text">
          {t("feed.more", { count: list.length - shown })}
        </button>
      ) : null}
    </div>
  );
}
