import { useQuery } from "@tanstack/react-query";
import { Card } from "@/components/ui/card";
import Sparkline from "@/components/ui/sparkline";
import { Term } from "@/components/ui/term";
import { isPrerender } from "@/lib/prerender";
import { loadPledgeTrend, pledgeSentence } from "@/lib/pledge-trend";

const month = (d: string) => new Date(`${d}T12:00:00+05:30`).toLocaleDateString("en-IN", { month: "short", year: "numeric", timeZone: "Asia/Kolkata" });

/** The share of the promoters' own holding that is <Term>pledged</Term>, over the last eight filings. Renders nothing with fewer than two. */
export default function PledgeTrend({ symbol }: { symbol: string }) {
  const { data } = useQuery({ queryKey: ["pledge-trend", symbol], queryFn: () => loadPledgeTrend(symbol), staleTime: 60 * 60_000, enabled: !isPrerender() });
  const sentence = data ? pledgeSentence(data, month) : null;
  if (!data || !sentence) return null;
  const anyPledge = data.some((p) => p.pct > 0);
  return (
    <Card className="flex flex-wrap items-center justify-between gap-x-6 gap-y-3 p-4 sm:p-5">
      <div className="min-w-0">
        <h3 className="text-sm font-semibold">Promoter shares <Term id="pledge">pledged</Term>, last {data.length} filings</h3>
        <p className="mt-1 text-sm text-muted-foreground">{sentence}</p>
        <p className="mt-1 text-xs text-muted-foreground">Percentage of the promoters&apos; own holding, from each quarter&apos;s shareholding filing with NSE.</p>
      </div>
      {anyPledge && <Sparkline values={data.map((p) => p.pct)} width={160} height={44} tone="neutral" label={`Pledged share of promoter holding over ${data.length} filings, from ${data[0].pct.toFixed(1)}% to ${data[data.length - 1].pct.toFixed(1)}%`} />}
    </Card>
  );
}
