import { useQuery } from "@tanstack/react-query";
import { ExternalLink } from "lucide-react";
import { Card } from "@/components/ui/card";
import { isPrerender } from "@/lib/prerender";
import { loadShareIssues, type ShareIssue } from "@/lib/stock-extras";
import { shortDate } from "@/lib/market-data";
import { shortRupees, webHref } from "@/lib/stock-disclosures";

const KINDS = { qip: "Qualified institutional placement", preferential: "Preferential issue" };

/** Only what the filing gives; a figure it left out or mistyped is not shown. */
const figures = (r: ShareIssue) => [
  r.shares !== null && `${r.shares.toLocaleString("en-IN")} shares`,
  r.price !== null && `₹${r.price.toLocaleString("en-IN")} a share`,
  r.amount !== null && `${shortRupees(r.amount)} raised`,
  r.buyers !== null && `${r.buyers.toLocaleString("en-IN")} ${r.buyers === 1 ? "buyer" : "buyers"}`,
  r.listed_on && `listed ${shortDate(r.listed_on)}`,
].filter(Boolean).join(" · ");

/** New shares the company sold to large or chosen investors, outside a public offer. */
export default function ShareIssues({ symbol }: { symbol: string }) {
  const { data = [] } = useQuery({ queryKey: ["share-issues", symbol], queryFn: () => loadShareIssues(symbol), staleTime: 60 * 60_000, enabled: !isPrerender() });
  if (data.length === 0) return null;
  return (
    <Card className="p-4 sm:p-5">
      <h2 className="text-h3">New shares sold to large investors</h2>
      <p className="mt-1 text-sm text-muted-foreground">
        A qualified institutional placement sells new shares to institutions; a preferential issue sells them to chosen buyers.
      </p>
      <ul className="mt-3 divide-y divide-border">
        {data.map((r) => (
          <li key={`${r.kind}:${r.app_id}`} className="py-2 text-sm">
            <div className="flex flex-wrap items-baseline justify-between gap-x-3">
              <span className="font-medium">{KINDS[r.kind]}</span>
              <span className="text-xs tabular-nums text-muted-foreground">Allotted {shortDate(r.allotted_on)}</span>
            </div>
            <p className="mt-0.5 tabular-nums text-muted-foreground">{figures(r)}</p>
            {webHref(r.filing_url) && (
              <a href={webHref(r.filing_url)} target="_blank" rel="noopener noreferrer nofollow" className="inline-flex min-h-11 items-center gap-1.5 text-xs underline hover:text-primary">
                Filing with NSE <ExternalLink className="h-3 w-3" aria-hidden="true" />
              </a>
            )}
          </li>
        ))}
      </ul>
    </Card>
  );
}
