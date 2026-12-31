import { useQuery } from "@tanstack/react-query";
import { Card } from "@/components/ui/card";
import { ExtraFigure } from "@/components/stock/ExtraFigure";
import { loadMarginRate } from "@/lib/borrowing";
import { shortDate } from "@/lib/market-data";
import { isPrerender } from "@/lib/prerender";

const EXAMPLE = 100_000;
const pct = (v: number) => `${v.toFixed(2)}%`;

/** The clearing house's own margin on this share, before anything a broker adds. */
export default function MarginRate({ symbol }: { symbol: string }) {
  const { data } = useQuery({ queryKey: ["margin-rate", symbol], queryFn: () => loadMarginRate(symbol), staleTime: 60 * 60_000, enabled: !isPrerender() });
  if (!data) return null;
  return (
    <Card className="min-w-0 p-4 sm:p-5">
      <h2 className="text-h3">Exchange margin on this share</h2>
      <p className="mt-1 text-sm text-muted-foreground">
        What the clearing house asks for on a trade until it settles: {pct(data.total_pct)} of the value, or ₹{Math.round((EXAMPLE * data.total_pct) / 100).toLocaleString("en-IN")} on ₹1 lakh. Rules and brokers can ask for more.
      </p>
      <dl className="mt-3 grid grid-cols-2 gap-2 lg:grid-cols-4">
        <ExtraFigure label="Total" value={pct(data.total_pct)} />
        <ExtraFigure label="For a usual bad day" value={pct(data.var_pct)} note="value at risk" />
        <ExtraFigure label="For an extreme day" value={pct(data.extreme_pct)} note="extreme loss margin" />
        <ExtraFigure label="Extra on this share" value={data.extra_pct > 0 ? pct(data.extra_pct) : "None"} note="set by the exchange" />
      </dl>
      <p className="mt-3 text-xs text-muted-foreground">NSE Clearing&apos;s last margin file of {shortDate(data.as_of)}.</p>
    </Card>
  );
}
