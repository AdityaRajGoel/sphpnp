import { useQuery } from "@tanstack/react-query";
import { Card } from "@/components/ui/card";
import { SectionHeading } from "@/components/markets/chart-kit";
import { useStackTable } from "@/hooks/use-stack-table";
import { FUND_RULES, getFundsAbroad } from "@/lib/funds-abroad";
import { shortDate } from "@/lib/market-data";
import type { Market } from "@/lib/market-pages";
import { signed, signedTone } from "@/lib/world-instruments";

/** Rupee mutual funds that invest in this market, by name. A list, not a ranking. */
export default function FundsAbroad({ market }: { market: Market }) {
  const stackRef = useStackTable();
  const { data } = useQuery({ queryKey: ["funds-abroad", market.slug], queryFn: () => getFundsAbroad(market.slug), enabled: market.slug in FUND_RULES, staleTime: 6 * 60 * 60_000 });
  if (!data?.length) return null;
  const about = market.slug === "bonds" ? "US government bonds" : market.name;
  return (
    <section aria-labelledby="funds" className="mt-12 scroll-mt-28">
      <SectionHeading id="funds" title={`Indian funds that invest in ${about}`} subtitle="Bought in rupees like any other mutual fund. Direct plans, in order of name." />
      <Card className="mt-4 overflow-x-auto p-0">
        <table ref={stackRef} className="stack-table w-full text-sm">
          <caption className="sr-only">Indian mutual funds that invest in {about}</caption>
          <thead className="bg-muted/40 text-muted-foreground"><tr>
            <th scope="col" className="px-4 py-2.5 text-left font-medium">Fund</th><th scope="col" className="px-3 py-2.5 text-right font-medium">NAV</th>
            <th scope="col" className="px-3 py-2.5 text-right font-medium">1Y</th><th scope="col" className="px-3 py-2.5 text-right font-medium">3Y a year</th><th scope="col" className="px-4 py-2.5 text-right font-medium">5Y a year</th>
          </tr></thead>
          <tbody>
            {data.map((f) => (
              <tr key={f.scheme_code} className="border-t">
                <th scope="row" className="px-4 py-2 text-left font-medium">{f.scheme_name}</th>
                <td className="whitespace-nowrap px-3 py-2 text-right tabular-nums">₹{f.nav.toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}<span className="block text-xs text-muted-foreground max-md:ml-1.5 max-md:inline">{shortDate(f.nav_date)}</span></td>
                {[f.ret_1y, f.ret_3y, f.ret_5y].map((v, i) => <td key={i} className={`px-3 py-2 text-right tabular-nums last:pr-4 ${signedTone(v)}`}>{signed(v)}</td>)}
              </tr>
            ))}
          </tbody>
        </table>
      </Card>
      <p className="mt-2 text-xs text-muted-foreground">NAVs from AMFI. Exchange-traded funds are not in this list. Some of these funds stop taking new money when the industry nears its overseas limit. Mutual fund investments are subject to market risks; read all scheme related documents carefully.</p>
    </section>
  );
}
