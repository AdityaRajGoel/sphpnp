import { useQuery } from "@tanstack/react-query";
import { Card } from "@/components/ui/card";
import { useHolders } from "@/components/stock/HolderDetail";
import { isPrerender } from "@/lib/prerender";
import { fundingChange, loadMarginFunding, type FundingDay } from "@/lib/stock-extras";
import { shortDate } from "@/lib/market-data";
import { signedNumber } from "@/lib/format-market";
import { shortRupees } from "@/lib/stock-disclosures";

/** The exchange files amounts in lakh. */
const LAKH = 100_000;
const PERIODS = [{ label: "Over a week", back: 7 }, { label: "Over a month", back: 30 }];

const Figure = ({ label, value, note }: { label: string; value: string; note?: string }) => (
  <div className="min-w-0 rounded-xl bg-muted/60 px-3 py-2.5">
    <dt className="text-xs text-muted-foreground">{label}</dt>
    <dd className="mt-0.5 font-mono text-sm font-medium tabular-nums">{value}</dd>
    {note && <dd className="text-xs text-muted-foreground">{note}</dd>}
  </div>
);

function Changes({ days, shareCountChanged }: { days: FundingDay[]; shareCountChanged: string | null }) {
  return PERIODS.map(({ label, back }) => {
    const change = fundingChange(days, back, shareCountChanged);
    return change && <Figure key={back} label={label} value={signedNumber(change.pct, 1, "%")} note={`in shares, since ${shortDate(change.since)}`} />;
  });
}

/** Shares of this stock that are held with money a broker lent for them. */
export default function MarginFunding({ symbol }: { symbol: string }) {
  const { data } = useQuery({ queryKey: ["margin-funding", symbol], queryFn: () => loadMarginFunding(symbol), staleTime: 60 * 60_000, enabled: !isPrerender() });
  const { data: holders } = useHolders(symbol);
  if (!data) return null;
  const [latest] = data.days;
  // The company's own count is from its last filing: a split or bonus since then puts the two out of step.
  const comparable = holders && !(data.shareCountChanged && data.shareCountChanged > holders.quarter_end);
  const ofCompany = comparable && holders.shares ? (latest.shares / holders.shares) * 100 : null;
  return (
    <Card className="min-w-0 p-4 sm:p-5">
      <h2 className="text-h3">Shares bought with borrowed money</h2>
      <p className="mt-1 text-sm text-muted-foreground">
        Under the margin trading facility a buyer pays part of the price and a broker lends the rest. This is what was still borrowed against this stock.
      </p>
      <dl className="mt-3 grid grid-cols-2 gap-2 lg:grid-cols-4">
        <Figure label="Shares funded" value={latest.shares.toLocaleString("en-IN")}
          note={ofCompany === null ? undefined : `${ofCompany < 0.01 ? "under 0.01" : ofCompany.toFixed(2)}% of the company's shares`} />
        <Figure label="Amount lent" value={shortRupees(latest.amount * LAKH)} />
        <Changes days={data.days} shareCountChanged={data.shareCountChanged} />
      </dl>
      <p className="mt-3 text-xs text-muted-foreground">
        NSE&apos;s margin trading file for {shortDate(latest.as_of)}. Across all stocks: {shortRupees(data.marketAmount * LAKH)}.
      </p>
    </Card>
  );
}
