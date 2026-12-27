import { SectionHeading } from "@/components/markets/chart-kit";
import Figures, { type Figure } from "@/components/world/Figures";
import { shortDate } from "@/lib/market-data";
import { rowRange, type MarketRow } from "@/lib/market-pages";
import type { WorldStock } from "@/lib/world-stocks";
import { bigDollars, bigRupees, CURRENCY_WORDS, plain, signed, type Company, type Facts } from "@/lib/world-instruments";

const percent = (value: number | null) => plain(value, "%");

function companyFigures(facts: Facts): Figure[] {
  const year = facts.year_end ? `Year to ${shortDate(facts.year_end)}` : undefined;
  return [
    { label: "Market value", value: bigRupees(facts.cap_inr), note: facts.cap_usd ? bigDollars(facts.cap_usd) : undefined },
    { label: "Price to earnings (P/E)", value: plain(facts.pe), note: "On the past twelve months' profit" },
    { label: "Price to book (P/B)", value: plain(facts.pb), note: "Against net assets" },
    { label: "Dividend yield", value: percent(facts.dividend_yield), note: "Paid in the past twelve months" },
    { label: "Revenue growth", value: signed(facts.revenue_growth), note: year },
    { label: "Net profit margin", value: percent(facts.margin), note: year },
    { label: "Return on equity", value: percent(facts.roe), note: year },
    { label: "Debt to equity", value: plain(facts.debt_equity, "", 2), note: "Total debt against shareholders' equity" },
  ];
}

/** What the daily list knows of a company whose accounts have not been read yet. */
const listedFigures = (s: WorldStock): Figure[] => [
  { label: "Market value", value: bigRupees(s.cap_inr), note: bigDollars(s.cap_usd) },
  { label: "Price to earnings (P/E)", value: plain(s.pe), note: "On the past twelve months' profit" },
  { label: "Price to book (P/B)", value: plain(s.pb), note: "Against net assets" },
  { label: "Dividend yield", value: percent(s.dividend_yield), note: "Paid in the past twelve months" },
  { label: "Next results", value: s.next_results ? shortDate(s.next_results) : null, note: s.results_estimated ? "Expected date, not confirmed" : undefined },
];

function resultsFigures(eps: number | null | undefined, valuation: Company["valuation"]): Figure[] {
  if (!valuation) return [];
  const { currency, next_results: next } = valuation;
  return [
    ...(typeof eps === "number" ? [{ label: "Earnings per share", value: plain(eps), note: `Past twelve months${currency ? `, in ${CURRENCY_WORDS[currency] ?? currency}` : ""}` }] : []),
    ...(next && Date.parse(next.date) > Date.now() ? [{ label: "Next results", value: shortDate(next.date), note: next.estimated ? "Expected date, not confirmed" : undefined }] : []),
  ];
}

/** Valuation and profitability of a company, and the year's range of anything. */
export default function KeyFigures({ name, row, facts, valuation, stock = null }: { name: string; row: MarketRow | null; facts: Facts | null; valuation: Company["valuation"]; stock?: WorldStock | null }) {
  const range = row ? rowRange(row) : null;
  // Without a history of closes the range is the exchange's own, which counts prices within the day.
  const what = row?.spark.length ? "close" : "price";
  const figures: Figure[] = [
    ...(facts ? companyFigures(facts) : stock ? listedFigures(stock) : []),
    ...resultsFigures(facts?.eps, valuation),
    { label: `Highest ${what} in a year`, value: range?.high ?? null },
    { label: `Lowest ${what} in a year`, value: range?.low ?? null },
    ...(range && row?.high52 && row.low52 && row.kind !== "yield" ? [
      { label: "Below the year's high", value: signed((row.last / row.high52 - 1) * 100) },
      { label: "Above the year's low", value: signed((row.last / row.low52 - 1) * 100) },
    ] : []),
    ...(stock ? [
      { label: "Against its 50-day average", value: signed(stock.vs_ma50), note: "Price against the average close" },
      { label: "Against its 200-day average", value: signed(stock.vs_ma200) },
      { label: "Traded a day", value: bigDollars(stock.turnover_usd || null), note: "Average over three months" },
      { label: "Place in its market", value: `${stock.rank.toLocaleString("en-IN")}`, note: "By market value, on our list" },
    ] : []),
  ];
  if (!figures.some((f) => f.value !== null && f.value !== "—")) return null;
  return (
    <section aria-labelledby="figures" className="mt-8 scroll-mt-28">
      <SectionHeading id="figures" title="Key figures" />
      <div className="mt-4"><Figures label={`Key figures of ${name}`} figures={figures} /></div>
    </section>
  );
}
