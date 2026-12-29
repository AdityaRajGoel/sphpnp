import { useSearchParams } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import FAQ from "@/components/FAQ";
import CalculatorShell from "@/components/calculators/CalculatorShell";
import Controls from "@/components/past-value/Controls";
import Outcome from "@/components/past-value/Outcome";
import { Card } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { LoadingNotice } from "@/components/ui/loading-notice";
import { GROUPS, getAvailable, getSeries } from "@/lib/moves-together-data";
import { PAST_VALUE_PATH, choicesParams, parseChoices, type Choices } from "@/lib/past-value";

const TITLE = "What it would have become";
const SEO_TITLE = "Past Value Calculator: Nifty, Gold, S&P 500 in Rupees";
const DESCRIPTION = "See what money put into Nifty 50, gold, S&P 500, coins or world companies became over 1 to 10 years, in rupees, from real month-end prices.";
const FAQS = [
  { q: "Is this a forecast?", a: "No. It uses only prices that have already happened. No return is assumed. Past figures say nothing about the future." },
  { q: "How is the monthly amount worked out?", a: "Your amount buys at the price at the end of each month. Everything bought is then valued at the latest price. The current month is not over, so nothing is bought in it." },
  { q: "What is the yearly rate?", a: "It is the single rate a year that turns the money put in, on the dates it went in, into the final value. It is often called XIRR. It is not shown for less than a year of prices." },
  { q: "What is not counted?", a: "Dividends, taxes, brokerage, fund costs and currency conversion charges. An index is only a measure and cannot be bought directly, so a real holding would differ." },
];
const KNOWN = new Set(GROUPS.flatMap((g) => g.assets.map((a) => a.symbol)));
const HOUR_MS = 60 * 60_000;

export default function PastValueCalculatorPage() {
  const [params, setParams] = useSearchParams();
  const choices = parseChoices(params, KNOWN);
  const available = useQuery({ queryKey: ["past-value-available"], queryFn: getAvailable, staleTime: HOUR_MS, retry: 1 });
  const series = useQuery({ queryKey: ["past-value-series", choices.assets], queryFn: () => getSeries(choices.assets), staleTime: HOUR_MS, retry: 1 });
  const change = (next: Partial<Choices>) => {
    const merged = { ...choices, ...next };
    // Read back through the parser, so a change of mode also brings the amount inside its new limits.
    setParams(choicesParams(parseChoices(choicesParams(merged), KNOWN)), { replace: true, preventScrollReset: true });
  };
  const inputs = series.data && choices.assets.map((symbol) => ({ symbol, series: series.data.get(symbol)?.series ?? new Map<string, number>(), asOf: series.data.get(symbol)?.asOf ?? null }));

  return (
    <CalculatorShell
      path={PAST_VALUE_PATH}
      name={TITLE}
      seoTitle={SEO_TITLE}
      description={DESCRIPTION}
      intro="Pick up to three things, an amount and a period. See what that money became in rupees, using real prices from the past."
      notes="This is history, not a forecast. Dividends, taxes, brokerage, fund costs and currency conversion charges are not counted. An index cannot be bought directly. Past figures say nothing about the future. Prices are from Yahoo Finance, turned into rupees at each month's exchange rate; Indian sector indices are from NSE's daily index files."
      faqItems={FAQS.map((f) => ({ question: f.q, answer: f.a }))}
    >
      <div className="space-y-6">
        <Controls choices={choices} available={available.data} onChange={change} />
        <div className="min-h-[90rem] md:min-h-[60rem]">
          {inputs ? (
            <Outcome inputs={inputs} choices={choices} />
          ) : series.isError ? (
            <Card className="p-8 text-center text-sm text-muted-foreground">The prices could not be loaded. Please try again in a few minutes.</Card>
          ) : (
            <div aria-busy="true" className="space-y-4"><LoadingNotice label="Loading prices" /><Skeleton className="h-[40rem] w-full" /></div>
          )}
        </div>
      </div>
      <div className="mt-10"><FAQ embedded title="Common questions" subtitle="About the figures on this page." items={FAQS} /></div>
    </CalculatorShell>
  );
}
