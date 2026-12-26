import { useQuery } from "@tanstack/react-query";
import { Link } from "react-router-dom";
import { ArrowRight } from "lucide-react";
import { Card } from "@/components/ui/card";
import TileGrid from "@/components/ui/tile-grid";
import { AutoTerm } from "@/components/ui/term";
import { nseIpoForSymbol, shortDate } from "@/lib/market-data";

const rupees = (n: number) => `₹${n.toLocaleString("en-IN", { maximumFractionDigits: 2 })}`;

/** For a company that listed through an IPO we have a page on: the issue's figures and the way there. */
export default function IpoOrigin({ symbol }: { symbol: string }) {
  const { data: ipo } = useQuery({ queryKey: ["nse-ipo-of", symbol], queryFn: () => nseIpoForSymbol(symbol), staleTime: 24 * 60 * 60_000 });
  if (!ipo?.ipo_slug || !ipo.listing_date) return null;
  const { price_band_min: lo, price_band_max: hi } = ipo;
  const facts: [string, string][] = [
    ["Listed on", shortDate(ipo.listing_date)],
    ...(ipo.issue_price !== null ? [["Issue price", rupees(ipo.issue_price)] as [string, string]] : []),
    ...(hi !== null ? [["Price band", lo !== null && lo !== hi ? `${rupees(lo)}–${hi.toLocaleString("en-IN")}` : rupees(hi)] as [string, string]] : []),
    ...(ipo.subscription_times !== null ? [["Subscribed on NSE", `${ipo.subscription_times.toFixed(2)}x`] as [string, string]] : []),
  ];
  return (
    <Card className="p-4 sm:p-5">
      <h2 className="text-h3">Its IPO</h2>
      <TileGrid as="dl" plain className="mt-3 text-sm">
        {facts.map(([label, value]) => <div key={label}><dt className="text-xs text-muted-foreground"><AutoTerm context="ipo">{label}</AutoTerm></dt><dd className="mt-0.5 font-semibold tabular-nums">{value}</dd></div>)}
      </TileGrid>
      <p className="mt-3 text-xs text-muted-foreground">Prices as they were at the time of the issue, before any later split or bonus.</p>
      <Link to={`/ipo/${ipo.ipo_slug}`} className="mt-3 inline-flex min-h-11 items-center gap-1 text-sm font-medium text-secondary underline-offset-4 hover:underline md:min-h-0">See the IPO page <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" /></Link>
    </Card>
  );
}
