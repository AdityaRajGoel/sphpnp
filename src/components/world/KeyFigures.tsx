import { SectionHeading } from "@/components/markets/chart-kit";
import Figures, { type Figure } from "@/components/world/Figures";
import { shortDate } from "@/lib/market-data";
import { rowRange, type MarketRow } from "@/lib/market-pages";
import { bigDollars, bigRupees, plain, signed, type Facts } from "@/lib/world-instruments";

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

/** Valuation and profitability of a company, and the year's range of anything. */
export default function KeyFigures({ name, row, facts }: { name: string; row: MarketRow | null; facts: Facts | null }) {
  const range = row ? rowRange(row) : null;
  const figures: Figure[] = [
    ...(facts ? companyFigures(facts) : []),
    { label: "Highest close in a year", value: range?.high ?? null },
    { label: "Lowest close in a year", value: range?.low ?? null },
    ...(range && row?.high52 && row.low52 && row.kind !== "yield" ? [
      { label: "Below the year's high", value: signed((row.last / row.high52 - 1) * 100) },
      { label: "Above the year's low", value: signed((row.last / row.low52 - 1) * 100) },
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
