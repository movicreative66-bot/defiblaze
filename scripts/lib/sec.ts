/**
 * SEC EDGAR (free, no key; reuse allowed: https://www.sec.gov/about/webmaster-frequently-asked-questions).
 * Fair access: a User-Agent naming the client and a contact, at most 10 requests per second
 * (https://www.sec.gov/developer). Endpoints: company_tickers.json, submissions/CIK##########.json and
 * api/xbrl/companyfacts/CIK##########.json (docs/DATA_SOURCES.md).
 */
import { z } from "zod";
import { fetchJson } from "./http";

export const SEC_USER_AGENT = "DefiBlaze defiblaze.online contacto@defiblaze.online";
const headers = { "User-Agent": SEC_USER_AGENT, Accept: "application/json" };

let last = 0;
/** Keeps us under 10 requests per second (one request every 125 ms). */
async function pace(): Promise<void> {
  const wait = last + 125 - Date.now();
  if (wait > 0) await new Promise((r) => setTimeout(r, wait));
  last = Date.now();
}

const TickersSchema = z.record(z.string(), z.object({ cik_str: z.number(), ticker: z.string(), title: z.string() }));

export async function secTickers(): Promise<Map<string, { cik: number; title: string }>> {
  await pace();
  const res = await fetchJson("https://www.sec.gov/files/company_tickers.json", TickersSchema, { label: "SEC company_tickers", headers, retries: 2 });
  return new Map(Object.values(res).map((r) => [r.ticker.toUpperCase(), { cik: r.cik_str, title: r.title }]));
}

const pad = (cik: number) => String(cik).padStart(10, "0");

const SubmissionsSchema = z.object({ name: z.string(), sic: z.string().nullable().optional(), sicDescription: z.string().nullable().optional() });

export async function secSubmissions(cik: number) {
  await pace();
  return fetchJson(`https://data.sec.gov/submissions/CIK${pad(cik)}.json`, SubmissionsSchema, { label: `SEC submissions ${cik}`, headers, retries: 2 });
}

const Fact = z.object({
  start: z.string().optional(),
  end: z.string(),
  val: z.number(),
  form: z.string().optional(),
  filed: z.string().optional(),
  fp: z.string().nullable().optional(),
});
type FactRow = z.infer<typeof Fact>;
const Concept = z.object({ units: z.record(z.string(), z.array(Fact)) });
const FactsSchema = z.object({
  facts: z.object({
    "us-gaap": z.record(z.string(), Concept).optional(),
    dei: z.record(z.string(), Concept).optional(),
  }),
});
export type CompanyFacts = z.infer<typeof FactsSchema>;

export async function secCompanyFacts(cik: number): Promise<CompanyFacts> {
  await pace();
  return fetchJson(`https://data.sec.gov/api/xbrl/companyfacts/CIK${pad(cik)}.json`, FactsSchema, {
    label: `SEC companyfacts ${cik}`,
    headers,
    retries: 2,
    timeoutMs: 120_000,
  });
}

const DAY = 86_400_000;
const days = (a: string, b: string) => (Date.parse(b) - Date.parse(a)) / DAY;
const FORMS = new Set(["10-K", "10-Q", "10-K/A", "10-Q/A"]);

function rows(facts: CompanyFacts, tag: string, unit = "USD"): FactRow[] {
  return (facts.facts["us-gaap"]?.[tag]?.units[unit] ?? []).filter((r) => !r.form || FORMS.has(r.form));
}

/** Latest value of a duration concept over the trailing twelve months, with its end date. */
function ttmOf(facts: CompanyFacts, tag: string): { value: number; end: string } | null {
  const all = rows(facts, tag).filter((r) => r.start);
  if (!all.length) return null;
  // Same period reported in several filings: the latest filing wins.
  const byPeriod = new Map<string, FactRow>();
  for (const r of all) {
    const k = `${r.start}|${r.end}`;
    const prev = byPeriod.get(k);
    if (!prev || (r.filed ?? "") > (prev.filed ?? "")) byPeriod.set(k, r);
  }
  const periods = [...byPeriod.values()];
  const dur = (r: FactRow) => days(r.start as string, r.end);
  const annual = periods.filter((r) => dur(r) > 350 && dur(r) < 380).sort((a, b) => b.end.localeCompare(a.end));
  const latestEnd = periods.reduce((m, r) => (r.end > m ? r.end : m), "");
  const fy = annual[0];
  if (fy && fy.end === latestEnd) return { value: fy.val, end: fy.end };
  // Latest year-to-date period (Q1, H1 or 9M) + last fiscal year − the same YTD a year earlier.
  const ytd = periods
    .filter((r) => r.end === latestEnd && dur(r) > 80 && dur(r) < 300)
    .sort((a, b) => dur(b) - dur(a))[0];
  if (!fy || !ytd) return fy ? { value: fy.val, end: fy.end } : null;
  const prior = periods.find((r) => Math.abs(days(r.end, ytd.end) - 365) < 15 && Math.abs(dur(r) - dur(ytd)) < 15);
  if (!prior || ytd.end <= fy.end) return { value: fy.val, end: fy.end };
  return { value: fy.val + ytd.val - prior.val, end: ytd.end };
}

/** First tag that has data (companies use different revenue/debt tags). */
function firstTtm(facts: CompanyFacts, tags: string[]) {
  let best: { value: number; end: string } | null = null;
  for (const t of tags) {
    const v = ttmOf(facts, t);
    // Prefer the tag with the most recent period (tags get retired, e.g. SalesRevenueNet).
    if (v && (!best || v.end > best.end)) best = v;
  }
  return best;
}

/** Latest point-in-time value (balance sheet), from the most recent period end. */
function latestInstant(facts: CompanyFacts, tag: string, ns: "us-gaap" | "dei" = "us-gaap", unit = "USD"): { value: number; end: string } | null {
  const list = (facts.facts[ns]?.[tag]?.units[unit] ?? []).filter((r) => !r.start);
  if (!list.length) return null;
  const end = list.reduce((m, r) => (r.end > m ? r.end : m), "");
  // Several share classes on the same date are summed; the same value filed twice is counted once.
  const atEnd = list.filter((r) => r.end === end);
  const latestFiled = atEnd.reduce((m, r) => ((r.filed ?? "") > m ? (r.filed ?? "") : m), "");
  const sameFiling = atEnd.filter((r) => (r.filed ?? "") === latestFiled);
  return { value: sameFiling.reduce((a, r) => a + r.val, 0), end };
}

function firstInstant(facts: CompanyFacts, tags: string[]) {
  let best: { value: number; end: string } | null = null;
  for (const t of tags) {
    const v = latestInstant(facts, t);
    if (v && (!best || v.end > best.end)) best = v;
  }
  return best;
}

type Point = { value: number; end: string } | null;
/** The candidate with the most recent period end (companies switch tags over the years). */
function newest(...points: Point[]): Point {
  return points.reduce<Point>((best, p) => (p && (!best || p.end > best.end) ? p : best), null);
}

/** Shares outstanding: cover page (dei), else the balance sheet, else diluted weighted average. */
function sharesPoint(facts: CompanyFacts): { point: Point; list: FactRow[] } {
  const dei = (facts.facts.dei?.EntityCommonStockSharesOutstanding?.units.shares ?? []).filter((r) => !r.start);
  const bs = rows(facts, "CommonStockSharesOutstanding", "shares").filter((r) => !r.start);
  const wa = rows(facts, "WeightedAverageNumberOfDilutedSharesOutstanding", "shares").filter((r) => r.start && days(r.start, r.end) < 100);
  const waEnd = wa.reduce((m, r) => (r.end > m ? r.end : m), "");
  const waLast = wa.filter((r) => r.end === waEnd).sort((a, b) => (b.filed ?? "").localeCompare(a.filed ?? ""))[0];
  const options: { point: Point; list: FactRow[] }[] = [
    { point: dei.length ? latestInstant(facts, "EntityCommonStockSharesOutstanding", "dei", "shares") : null, list: dei },
    { point: bs.length ? latestInstant(facts, "CommonStockSharesOutstanding", "us-gaap", "shares") : null, list: bs },
    { point: waLast ? { value: waLast.val, end: waEnd } : null, list: wa },
  ];
  // The cover page wins unless it is clearly older (some filers stopped tagging it); then the newest.
  const newestEnd = options.reduce((m, o) => (o.point && o.point.end > m ? o.point.end : m), "");
  return options.find((o) => o.point && o.point.value > 0 && days(o.point.end, newestEnd) < 120) ?? { point: null, list: [] };
}

/** Shares outstanding about a year before the latest count, from the same source. */
function sharesYearAgo(list: FactRow[], latestEnd: string): number | null {
  const target = Date.parse(latestEnd) - 365 * DAY;
  const ends = [...new Set(list.map((r) => r.end))].filter((e) => Math.abs(Date.parse(e) - target) < 75 * DAY);
  if (!ends.length) return null;
  const end = ends.sort((a, b) => Math.abs(Date.parse(a) - target) - Math.abs(Date.parse(b) - target))[0];
  const atEnd = list.filter((r) => r.end === end);
  const latestFiled = atEnd.reduce((m, r) => ((r.filed ?? "") > m ? (r.filed ?? "") : m), "");
  return atEnd.filter((r) => (r.filed ?? "") === latestFiled).reduce((a, r) => a + r.val, 0);
}

export interface Fundamentals {
  /** End of the latest reported period used for the TTM figures. */
  periodEnd: string;
  revenue: number;
  revenuePrevYear: number | null;
  netIncome: number;
  operatingCashFlow: number;
  capex: number;
  operatingIncome: number | null;
  depreciation: number | null;
  interestExpense: number | null;
  debt: number;
  cash: number;
  shares: number;
  sharesYearAgo: number | null;
  dividends: number;
  buybacks: number;
}

const REVENUE = [
  "Revenues",
  "RevenueFromContractWithCustomerExcludingAssessedTax",
  "RevenueFromContractWithCustomerIncludingAssessedTax",
  "SalesRevenueNet",
];

/** Trailing-twelve-month fundamentals, or null when the company does not report in US GAAP. */
export function extractFundamentals(facts: CompanyFacts): Fundamentals | null {
  const revenue = firstTtm(facts, REVENUE);
  const netIncome = firstTtm(facts, ["NetIncomeLoss", "ProfitLoss"]);
  const ocf = firstTtm(facts, ["NetCashProvidedByUsedInOperatingActivities", "NetCashProvidedByUsedInOperatingActivitiesContinuingOperations"]);
  let { point: shares, list: shareRows } = sharesPoint(facts);
  if (!revenue || !netIncome || !ocf) return null;
  // No current share count (some filers only tag it per share class): net income ÷ diluted EPS.
  if (!shares || days(shares.end, revenue.end) > 200) {
    const epsRows = rows(facts, "EarningsPerShareDiluted", "USD/shares");
    const eps = epsRows.length ? ttmOf({ facts: { "us-gaap": { EarningsPerShareDiluted: { units: { USD: epsRows } } } } }, "EarningsPerShareDiluted") : null;
    shares = eps && eps.value > 0 && netIncome.value > 0 && eps.end === netIncome.end ? { value: netIncome.value / eps.value, end: eps.end } : null;
    shareRows = [];
  }
  if (!shares || shares.value <= 0) return null;
  // Anything older than ~13 months before the latest period is a retired tag, not current data.
  const fresh = (p: Point): Point => (p && days(p.end, revenue.end) < 400 ? p : null);

  // Revenue of the fiscal year before the latest one, for growth.
  const annualRevenue = REVENUE.flatMap((t) => rows(facts, t))
    .filter((r) => r.start && days(r.start, r.end) > 350 && days(r.start, r.end) < 380)
    .sort((a, b) => b.end.localeCompare(a.end));
  const lastFyEnd = annualRevenue[0]?.end;
  const prevFy = lastFyEnd ? annualRevenue.find((r) => Math.abs(days(r.end, lastFyEnd) - 365) < 20) : undefined;

  const split = (() => {
    const non = latestInstant(facts, "LongTermDebtNoncurrent");
    const cur = latestInstant(facts, "LongTermDebtCurrent");
    if (!non) return null;
    return { value: non.value + (cur && cur.end === non.end ? cur.value : 0), end: non.end };
  })();
  const longDebt = fresh(newest(firstInstant(facts, ["LongTermDebt", "LongTermDebtAndCapitalLeaseObligations"]), split))?.value ?? 0;
  const shortDebt = fresh(firstInstant(facts, ["ShortTermBorrowings", "CommercialPaper"]))?.value ?? 0;
  const cash =
    (fresh(firstInstant(facts, ["CashAndCashEquivalentsAtCarryingValue", "CashCashEquivalentsRestrictedCashAndRestrictedCashEquivalents"]))?.value ?? 0) +
    (fresh(firstInstant(facts, ["ShortTermInvestments", "MarketableSecuritiesCurrent", "AvailableForSaleSecuritiesDebtSecuritiesCurrent"]))?.value ?? 0);
  // Dividends paid: cash-flow tag, else dividends declared, else per-share amount × shares.
  const perShare = (() => {
    for (const tag of ["CommonStockDividendsPerShareCashPaid", "CommonStockDividendsPerShareDeclared"]) {
      const list = rows(facts, tag, "USD/shares");
      if (!list.length) continue;
      const v = ttmOf({ facts: { "us-gaap": { [tag]: { units: { USD: list } } } } }, tag);
      if (v) return { value: v.value * shares.value, end: v.end };
    }
    return null;
  })();
  const dividends = fresh(
    newest(firstTtm(facts, ["PaymentsOfDividends", "PaymentsOfDividendsCommonStock"]), firstTtm(facts, ["DividendsCommonStockCash", "DividendsCommonStock", "DividendsCash"]), perShare),
  );

  return {
    periodEnd: revenue.end,
    revenue: revenue.value,
    revenuePrevYear: prevFy?.val ?? null,
    netIncome: netIncome.value,
    operatingCashFlow: ocf.value,
    capex: fresh(firstTtm(facts, ["PaymentsToAcquirePropertyPlantAndEquipment", "PaymentsToAcquireProductiveAssets"]))?.value ?? 0,
    // Operating income, else pre-tax income + interest (same EBIT for EBITDA purposes).
    operatingIncome:
      fresh(firstTtm(facts, ["OperatingIncomeLoss"]))?.value ??
      (() => {
        const pretax = fresh(
          firstTtm(facts, [
            "IncomeLossFromContinuingOperationsBeforeIncomeTaxesExtraordinaryItemsNoncontrollingInterest",
            "IncomeLossFromContinuingOperationsBeforeIncomeTaxesMinorityInterestAndIncomeLossFromEquityMethodInvestments",
          ]),
        );
        if (!pretax) return null;
        return pretax.value + (fresh(firstTtm(facts, ["InterestExpense", "InterestExpenseNonoperating", "InterestExpenseDebt"]))?.value ?? 0);
      })(),
    depreciation:
      fresh(firstTtm(facts, ["DepreciationDepletionAndAmortization", "DepreciationAndAmortization", "DepreciationAmortizationAndAccretionNet", "Depreciation"]))?.value ?? null,
    interestExpense: fresh(firstTtm(facts, ["InterestExpense", "InterestExpenseNonoperating", "InterestExpenseDebt"]))?.value ?? null,
    debt: longDebt + shortDebt,
    cash,
    shares: shares.value,
    sharesYearAgo: sharesYearAgo(shareRows, shares.end),
    dividends: dividends?.value ?? 0,
    buybacks: fresh(firstTtm(facts, ["PaymentsForRepurchaseOfCommonStock"]))?.value ?? 0,
  };
}
