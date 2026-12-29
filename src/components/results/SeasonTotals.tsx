import { useId, useState } from "react";
import SeasonTable from "@/components/results/SeasonTable";
import { useSeason } from "@/components/results/useSeason";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { LoadingNotice } from "@/components/ui/loading-notice";
import { Skeleton } from "@/components/ui/skeleton";
import { shortDate } from "@/lib/market-data";
import { changeText, crores, quarterName, type Quarter, type Season } from "@/lib/results-season";

const ROWS_FIRST = 3;
const inr = (n: number) => n.toLocaleString("en-IN");
const withChange = (now: number, before: number) => {
  const change = changeText(now, before);
  return change ? `${crores(now)}, ${change}` : `${crores(now)} against ${crores(before)}`;
};

/** The one sentence with the market's totals. Missing totals are left out, never shown as zero. */
function headline({ companies, all, quarter }: Quarter): string | null {
  if (companies.salesNow === null || companies.salesBefore === null || all.profitNow === null || all.profitBefore === null) return null;
  return `In the quarter to ${quarterName(quarter)}, sales were ${withChange(companies.salesNow, companies.salesBefore)}, and net profit was ${withChange(all.profitNow, all.profitBefore)}, for the same companies as a year earlier.`;
}

function Totals({ season }: { season: Season }) {
  const [open, setOpen] = useState(false);
  const tables = useId();
  const { shown, newest, early } = season;
  const next = early && newest !== shown ? { name: `Quarter to ${quarterName(newest.quarter)}`, quarter: newest } : null;
  const sentence = headline(shown);
  const rows = <T,>(list: T[]) => (open ? list : list.slice(0, ROWS_FIRST));
  const { all, lenders } = shown;
  return (
    <>
      {early && <p className="mt-2 text-sm font-medium">{`Results for the quarter to ${quarterName(newest.quarter)} are still coming in: ${inr(newest.all.filed)} of ${inr(newest.all.expected)} companies have filed.`}</p>}
      {sentence && <p className="mt-2 max-w-prose leading-relaxed">{sentence}</p>}
      <p className="mt-1 text-sm text-muted-foreground">{`${inr(all.filed)} of ${inr(all.expected)} companies have filed. Banks and finance companies are not in the sales figure, but their profit is in the total.`}</p>
      {lenders.salesNow !== null && lenders.salesBefore !== null && (
        <p className="mt-1 text-sm text-muted-foreground">{`Banks and finance companies earned interest income of ${withChange(lenders.salesNow, lenders.salesBefore)}.`}</p>
      )}
      <div id={tables} className="mt-4 space-y-4">
        <SeasonTable caption="Companies, by sector" sales="Sales" rows={rows(shown.companyLines)} next={next ? { name: next.name, lines: next.quarter.companyLines } : undefined} />
        {open && <SeasonTable caption="Banks and finance companies, by sector" sales="Interest income" rows={shown.lenderLines} next={next ? { name: next.name, lines: next.quarter.lenderLines } : undefined} />}
      </div>
      <Button variant="outline" size="sm" className="mt-3 h-11 md:h-9" aria-expanded={open} aria-controls={tables} onClick={() => setOpen(!open)}>
        {open ? "Show fewer sectors" : "Show all sectors, and banks"}
      </Button>
      <p className="mt-3 max-w-prose text-xs text-muted-foreground">
        {`Totals cover ${inr(all.compared)} companies. Left out: ${inr(all.jumped)} whose sales are more than four times, or under a quarter of, a year earlier, as after a merger or demerger, and ${inr(all.otherOut)} without figures that can be compared. Companies that report every half year are not counted. A parent company's figures include its subsidiaries, so a listed subsidiary is counted twice. Net profit includes one-off gains and losses.`}
      </p>
      <p className="mt-1 max-w-prose text-xs text-muted-foreground">
        {season.asOf
          ? `Source: company filings to NSE and BSE, last read on ${shortDate(season.asOf.slice(0, 10))}. A company counts as filed once its figures are read, which can be some days after it files.`
          : "Source: company filings to NSE and BSE."}
      </p>
    </>
  );
}

export default function SeasonTotals() {
  const season = useSeason();
  return (
    <section aria-labelledby="season-heading" className={`mt-6 ${season.isPending || season.data ? "min-h-[77rem] md:min-h-[34.5rem]" : ""}`}>
      <h2 id="season-heading" className="font-heading text-xl font-semibold">The results season, added up</h2>
      {season.isPending ? (
        <div className="mt-3 space-y-3" aria-busy="true"><LoadingNotice label="Loading the season totals" /><Skeleton className="h-96 w-full" /></div>
      ) : season.isError ? (
        <Card className="mt-3 p-4 text-sm text-muted-foreground">The season totals could not be loaded right now.</Card>
      ) : season.data ? (
        <Totals season={season.data} />
      ) : (
        <Card className="mt-3 p-4 text-sm text-muted-foreground">No quarter has enough figures to add up yet.</Card>
      )}
    </section>
  );
}
