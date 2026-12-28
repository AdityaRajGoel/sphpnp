import { useEffect, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import DataPageShell from "@/components/DataPageShell";
import { EmptyState } from "@/components/markets/chart-kit";
import CompanyLink from "@/components/stock/CompanyLink";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { LoadingNotice } from "@/components/ui/loading-notice";
import { Skeleton } from "@/components/ui/skeleton";
import { useStackTable } from "@/hooks/use-stack-table";
import { linkHref, shortCompanyName } from "@/lib/company-links";
import { directorPath, loadDirectors, type DirectorLine } from "@/lib/directors";

const STALE_MS = 60 * 60_000;
const SEARCH_DEBOUNCE_MS = 300;
const PAGE_ROWS = 40;
const MAX_ROWS = 400;
const FAQ = [
  { q: "Who is on this list?", a: "Everyone on the board of a company listed on NSE's main or SME board, from the governance report each company files every quarter: chairpersons, managing directors, other executives and independent directors." },
  { q: "How are two people with the same name told apart?", a: "Every director in India has a number of their own, and companies file it with the name. The pages follow that number, not the spelling, so one person stays on one page and namesakes stay on theirs." },
  { q: "How many boards may one person sit on?", a: "SEBI's rules allow seven listed companies at most. Someone who is a whole-time director of a listed company may be an independent director of only three." },
  { q: "What about boards of unlisted companies?", a: "They are not here. The reports cover seats on listed companies only." },
];

function DirectorsTable({ rows }: { rows: DirectorLine[] }) {
  const ref = useStackTable();
  return (
    <Card className="overflow-x-auto p-0">
      <table ref={ref} className="stack-table w-full text-sm">
        <caption className="sr-only">Directors of companies listed on NSE, those on the most boards first</caption>
        <thead className="bg-muted/40 text-xs text-muted-foreground">
          <tr>
            <th scope="col" className="px-4 py-2.5 text-left font-medium">Director</th>
            <th scope="col" className="px-3 py-2.5 text-right font-medium">Listed boards</th>
            <th scope="col" className="px-4 py-2.5 text-left font-medium">Companies</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((d) => (
            <tr key={d.slug} className="border-t align-top hover:bg-muted/30">
              <th scope="row" className="px-4 py-2.5 text-left font-medium"><Link to={directorPath(d.slug)} className="underline-offset-2 hover:text-secondary hover:underline">{d.name}</Link></th>
              <td className="px-3 py-2.5 text-right tabular-nums">{d.boards}</td>
              <td className="stack-wide px-4 py-2.5">
                {d.seats.map((s, i) => <span key={s.symbol}>{i > 0 && ", "}<CompanyLink href={linkHref("stock", s.symbol)}>{shortCompanyName(s.company)}</CompanyLink></span>)}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </Card>
  );
}

/** /directors: everyone on the board of an NSE-listed company, by name or by number of boards. */
export default function DirectorsPage() {
  const [params, setParams] = useSearchParams();
  const q = params.get("q") ?? "";
  const [term, setTerm] = useState(q);
  const [rows, setRows] = useState(PAGE_ROWS);
  useEffect(() => {
    if (term.trim() === q) return;
    const id = setTimeout(() => { setRows(PAGE_ROWS); setParams(term.trim() ? { q: term.trim() } : {}, { replace: true }); }, SEARCH_DEBOUNCE_MS);
    return () => clearTimeout(id);
  }, [term, q, setParams]);
  const query = useQuery({ queryKey: ["directors", q, rows], queryFn: () => loadDirectors(q, rows), staleTime: STALE_MS, placeholderData: keepPreviousData });
  const directors = query.data?.directors ?? [];
  const total = query.data?.total ?? 0;
  return (
    <DataPageShell
      path="/directors" seoTitle="Directors of Listed Companies in India" seoDescription="Look up any director of a company listed on NSE: every listed board they sit on, their role, when they joined and the committees they serve on."
      title="Directors" crumb="Directors" trail={[{ name: "Market Pulse", url: "/market-pulse" }]} faq={FAQ}
      description="Who sits on the boards of listed companies, and on which others."
    >
      <div data-list-state={query.isPending ? "loading" : query.isError ? "error" : "ready"}>
        <div className="w-full sm:w-80">
          <label htmlFor="directors-search" className="sr-only">Search by name</label>
          <Input id="directors-search" type="search" value={term} onChange={(e) => setTerm(e.target.value)} placeholder="Name of a director" maxLength={60} autoComplete="off" className="h-11 md:h-10" />
        </div>
        <section aria-labelledby="directors-heading" className="mt-5">
          <h2 id="directors-heading" className="mb-3 text-base font-semibold">
            {q ? "People found" : "On the most listed boards"}{total > 0 && <span className="ml-2 text-sm font-normal tabular-nums text-muted-foreground">{total.toLocaleString("en-IN")}</span>}
          </h2>
          {query.isPending ? <div className="space-y-4" aria-busy="true"><LoadingNotice label="Loading the directors" /><Skeleton className="h-96 w-full" /></div>
            : query.isError ? <Card className="p-8 text-center text-sm text-muted-foreground">The directors could not be loaded. Please try again shortly.</Card>
              : directors.length === 0 ? <EmptyState text="Nobody by that name sits on a listed board. Try the surname alone." />
                : <DirectorsTable rows={directors} />}
          {directors.length < total && rows < MAX_ROWS && (
            <Button variant="outline" className="mt-4 h-11" disabled={query.isFetching} onClick={() => setRows(rows + PAGE_ROWS)}>{query.isFetching ? "Loading" : "Show more"}</Button>
          )}
        </section>
        <p className="mt-8 rounded-md bg-muted/50 px-4 py-3 text-xs text-muted-foreground">From companies' quarterly governance reports to NSE. For information only.</p>
      </div>
    </DataPageShell>
  );
}
