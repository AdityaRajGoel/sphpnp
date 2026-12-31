import { useQuery } from "@tanstack/react-query";
import { Link } from "react-router-dom";
import { Card } from "@/components/ui/card";
import { ExtraFigure } from "@/components/stock/ExtraFigure";
import { shortDate } from "@/lib/market-data";
import { isPrerender } from "@/lib/prerender";
import { applicationKind, loadCompanyDrugs, recallClass, yearAgo } from "@/lib/us-drugs";

const SHOWN = 6;

/** What the US drug regulator approved for this company and its subsidiaries, and what they recalled there. */
export default function UsDrugRecords({ symbol }: { symbol: string }) {
  const { data } = useQuery({ queryKey: ["us-drugs", symbol], queryFn: () => loadCompanyDrugs(symbol), staleTime: 6 * 60 * 60_000, enabled: !isPrerender() });
  if (!data || data.approvals.length + data.recalls.length === 0) return null;
  const since = yearAgo();
  const lately = (rows: { day: string }[]) => rows.filter((r) => r.day > since).length.toLocaleString("en-IN");
  return (
    <Card className="p-4 sm:p-5">
      <h2 className="text-h3">Medicines in the US</h2>
      <p className="mt-1 text-sm text-muted-foreground">What the US drug regulator (FDA) approved for the company and its subsidiaries, and what they recalled there, over five years.</p>
      <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-4">
        <ExtraFigure label="Approved" value={lately(data.approvals)} note="in twelve months" />
        <ExtraFigure label="Approved" value={data.approvals.length.toLocaleString("en-IN")} note="in five years" />
        <ExtraFigure label="Recalls" value={lately(data.recalls)} note="in twelve months" />
        <ExtraFigure label="Recalls" value={data.recalls.length.toLocaleString("en-IN")} note="in five years" />
      </div>
      <div className="mt-4 grid gap-x-8 gap-y-5 lg:grid-cols-2">
        {data.approvals.length > 0 && (
          <div>
            <h3 className="text-sm font-semibold">Newest approvals</h3>
            <ul className="mt-1 divide-y divide-border">
              {data.approvals.slice(0, SHOWN).map((r) => (
                <li key={r.ref} className="py-2 text-sm">
                  <div className="flex justify-between gap-3"><span className="min-w-0 break-words font-medium">{r.product}</span><span className="shrink-0 text-xs tabular-nums text-muted-foreground">{shortDate(r.day)}</span></div>
                  <p className="text-xs text-muted-foreground">{applicationKind(r.class)}{r.detail && ` · ${r.detail}`}</p>
                </li>
              ))}
            </ul>
          </div>
        )}
        {data.recalls.length > 0 && (
          <div>
            <h3 className="text-sm font-semibold">Newest recalls</h3>
            <ul className="mt-1 divide-y divide-border">
              {data.recalls.slice(0, SHOWN).map((r) => (
                <li key={r.ref} className="py-2 text-sm">
                  <div className="flex justify-between gap-3"><span className="min-w-0 break-words font-medium">{r.product}{r.others > 0 && ` and ${r.others} more`}</span><span className="shrink-0 text-xs tabular-nums text-muted-foreground">{shortDate(r.day)}</span></div>
                  <p className="text-xs text-muted-foreground">{recallClass(r.class)}{r.open && " · still open"}</p>
                  {r.detail && <p className="mt-0.5 text-xs text-muted-foreground">Reason given: {r.detail}</p>}
                </li>
              ))}
            </ul>
          </div>
        )}
      </div>
      <p className="mt-3 text-xs text-muted-foreground">
        Source: openFDA, matched by company name, so a product filed under a partner&apos;s name is missing.{" "}
        <Link to="/us-drug-approvals" className="underline underline-offset-4 hover:text-secondary">See every Indian drug maker</Link>
      </p>
    </Card>
  );
}
