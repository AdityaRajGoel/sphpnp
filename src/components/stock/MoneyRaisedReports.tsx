import { useQuery } from "@tanstack/react-query";
import { ExternalLink } from "lucide-react";
import { Card } from "@/components/ui/card";
import { loadMoneyReports } from "@/lib/money-raised";
import { nseIpoFor, shortDate } from "@/lib/market-data";

/** Two years of quarters. */
const SHOWN = 8;

/** The quarterly reports on how a company used the money it raised from investors. */
export default function MoneyRaisedReports({ symbol, afterIpo = false }: { symbol: string; afterIpo?: boolean }) {
  const { data = [] } = useQuery({ queryKey: ["money-raised", symbol], queryFn: () => loadMoneyReports(symbol), staleTime: 60 * 60_000 });
  if (data.length === 0) return null;
  const hasAgency = data.some((r) => r.kind === "agency");
  return (
    <Card className="p-4 sm:p-5">
      <h2 className="text-h3">{afterIpo ? "How the IPO money is being used" : "How money raised from investors is used"}</h2>
      <p className="mt-1 text-sm text-muted-foreground">
        After raising money, a company reports each quarter whether it went where it said it would.{hasAgency ? " For larger issues an independent monitoring agency checks it too." : ""}
      </p>
      <ul className="mt-3 divide-y divide-border">
        {data.slice(0, SHOWN).map((r) => (
          <li key={r.id}>
            <a href={r.url} target="_blank" rel="noopener noreferrer" className="group flex min-h-11 items-center justify-between gap-3 py-2 text-sm">
              <span className="min-w-0">
                <span className="font-medium group-hover:text-secondary group-hover:underline">{r.kind === "agency" ? "Monitoring agency's report" : "Company's statement"}</span>
                {r.quarter && <span className="text-muted-foreground">, quarter to {r.quarter}</span>}
              </span>
              <span className="inline-flex shrink-0 items-center gap-1.5 text-xs tabular-nums text-muted-foreground">Filed {shortDate(r.published_at.slice(0, 10))} <ExternalLink className="h-3 w-3" aria-hidden="true" /></span>
            </a>
          </li>
        ))}
      </ul>
      <p className="mt-2 text-xs text-muted-foreground">Filings with BSE. Open a report for the amounts spent and any change of plan.</p>
    </Card>
  );
}

/** The same on an IPO's own page, once NSE has given the company its symbol. */
export function IpoMoneyReports({ slug }: { slug: string }) {
  const { data: nse } = useQuery({ queryKey: ["nse-ipo", slug], queryFn: () => nseIpoFor(slug), staleTime: 10 * 60_000 });
  return nse?.symbol ? <MoneyRaisedReports symbol={nse.symbol} afterIpo /> : null;
}
