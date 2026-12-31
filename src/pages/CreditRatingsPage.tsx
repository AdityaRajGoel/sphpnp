import { useDeferredValue, useMemo, useState } from "react";
import { useInfiniteQuery, useQuery } from "@tanstack/react-query";
import { Link, useSearchParams } from "react-router-dom";
import Filters from "@/components/credit-ratings/Filters";
import RatingsTable from "@/components/credit-ratings/RatingsTable";
import RecentMoves from "@/components/credit-ratings/RecentMoves";
import DataPageShell from "@/components/DataPageShell";
import FilingLinks from "@/components/links/FilingLinks";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { LoadingNotice } from "@/components/ui/loading-notice";
import SectionHeader from "@/components/ui/section-header";
import { Skeleton } from "@/components/ui/skeleton";
import { groupLines, loadCompany, loadFirstDay, loadWindow, matches, searchTerm, windowOf, type ActionFilter, type Line } from "@/lib/credit-rating-changes";
import { filedDay } from "@/lib/filing-facts";

const FAQ = [
  { q: "What is a credit rating?", a: "It is a rating agency's opinion on how likely a borrower is to pay interest and repay money on time. It is given to debt, such as bonds or bank loans. It is not about the share or its price." },
  { q: "What do the letters mean?", a: "For long-term debt, AAA is the agencies' highest grade, followed by AA, A, BBB and lower, down to D for default. Short-term debt has a separate scale that starts at A1+. Each agency writes the grades in its own way, so read the agency's own definitions." },
  { q: "What do reaffirmed, assigned, revised and withdrawn mean?", a: "Reaffirmed means the agency kept the rating. Assigned means it gave a new one. Revised means it changed the rating or something about it. Withdrawn means the agency stopped rating that debt, for example after it was repaid." },
  { q: "How is raised or lowered worked out?", a: "Only for filings marked revised. The new grade is compared with the earlier grade from the same agency on the same scale. Where that cannot be done, the filing is shown as revised only." },
];
const STEP = 40;
const STALE = 30 * 60_000;

function useRatings(term: string) {
  const [now] = useState(() => Date.now());
  const first = useQuery({ queryKey: ["credit-ratings-first"], queryFn: loadFirstDay, staleTime: STALE });
  const recent = useInfiniteQuery({
    queryKey: ["credit-ratings"],
    queryFn: ({ pageParam }) => loadWindow(pageParam, now),
    initialPageParam: 0,
    getNextPageParam: (_last, all) => (first.data && windowOf(all.length - 1, now).from > first.data ? all.length : undefined),
    staleTime: STALE,
  });
  const found = useQuery({ queryKey: ["credit-ratings-company", term], queryFn: () => loadCompany(term), enabled: term.length > 1, staleTime: STALE });
  const lines = useMemo(() => groupLines(recent.data?.pages.flat() ?? []), [recent.data]);
  const companyLines = useMemo(() => groupLines(found.data ?? []), [found.data]);
  const from = windowOf((recent.data?.pages.length ?? 1) - 1, now).from;
  // Older blocks exist only while the oldest filing held is before the block shown.
  const hasOlder = !!first.data && from > first.data;
  return { recent, found, lines, companyLines, from, hasOlder };
}

function List({ lines, pending, failed }: { lines: readonly Line[]; pending: boolean; failed: boolean }) {
  const [shown, setShown] = useState(STEP);
  if (pending) return <><LoadingNotice label="Loading the filings" /><Skeleton className="mt-4 h-96 w-full" /></>;
  if (failed) return <Card className="p-6 text-sm text-muted-foreground">The filings could not be loaded. Please try again shortly.</Card>;
  if (lines.length === 0) return <Card className="p-6 text-sm text-muted-foreground">No filing matches this choice.</Card>;
  return (
    <>
      <RatingsTable lines={lines.slice(0, shown)} caption="Credit rating actions, newest rating date first" />
      {lines.length > shown && <Button variant="outline" className="mt-4 min-h-11" onClick={() => setShown(shown + STEP)}>Show more lines</Button>}
    </>
  );
}

/** /credit-ratings: every rating action listed companies filed with NSE, across the market. */
export default function CreditRatingsPage() {
  const [params] = useSearchParams();
  const [action, setAction] = useState<ActionFilter>("all");
  const [agency, setAgency] = useState("");
  const [typed, setTyped] = useState(params.get("company") ?? "");
  const deferred = searchTerm(useDeferredValue(typed));
  const term = deferred.length > 1 ? deferred : "";
  const { recent, found, lines, companyLines, from, hasOlder } = useRatings(term);
  const pool = term ? companyLines : lines;
  const agencies = [...new Set(pool.flatMap((l) => l.agency ?? []))].sort();
  const state = recent.isPending ? "loading" : recent.isError ? "error" : lines.length === 0 && !hasOlder ? "empty" : "ready";

  return (
    <DataPageShell
      path="/credit-ratings" title="Credit ratings: what companies filed" crumb="Credit ratings" faq={FAQ}
      seoTitle="Credit Rating Changes: Filings Made to NSE"
      seoDescription="Credit ratings that CRISIL, ICRA, CARE, India Ratings and others gave, kept, changed or withdrew, as listed companies filed them with NSE, with each filing."
      description="Ratings on company debt, as filed with NSE. See what each agency raised, lowered, kept, added or withdrew."
    >
      <div data-list-state={state}>
        <p className="max-w-prose leading-relaxed">A credit rating is an agency's opinion on whether a borrower will repay its debt on time. It is about bonds and loans, not about the share. The opinion belongs to the agency, not to this site.</p>
        <p className="mt-2 text-sm"><Link to="/bonds/company" className="inline-flex min-h-11 items-center underline decoration-border underline-offset-4 hover:text-secondary">Company bonds listed on NSE</Link></p>
        {state === "loading" && <Skeleton className="mt-10 h-72 w-full" />}
        {state === "ready" && <RecentMoves lines={lines} />}
        <section aria-labelledby="all-actions" className="mt-10">
          <SectionHeader compact id="all-actions" title="All rating actions" description="Source: NSE, credit rating filings by companies. One line can cover many securities." />
          <Filters action={action} onAction={setAction} agency={agency} agencies={agencies} onAgency={setAgency} company={typed} onCompany={setTyped} />
          <p className="mt-3 text-xs text-muted-foreground">{term ? "The search covers every filing held here." : `Showing filings made to NSE since ${filedDay(from)}. Some carry an older rating date.`}</p>
          <div className="mt-4 min-h-[36rem]">
            {state === "empty"
              ? <Card className="p-6 text-sm text-muted-foreground">No filings are held yet. Please try again tomorrow.</Card>
              : <List key={[action, agency, term].join("|")} lines={pool.filter((l) => matches(l, action, agency))} pending={term ? found.isPending : recent.isPending} failed={term ? found.isError : recent.isError} />}
          </div>
          {!term && hasOlder && <Button variant="outline" className="mt-4 min-h-11" disabled={recent.isFetchingNextPage} onClick={() => void recent.fetchNextPage()}>Load older filings</Button>}
        </section>
        <FilingLinks here="/credit-ratings" />
        <p className="mt-10 rounded-md bg-muted/50 px-4 py-3 text-xs text-muted-foreground">
          Ratings, actions and dates are as filed by the company. A detail the filing does not give is left out. For information only, not investment advice.
        </p>
      </div>
    </DataPageShell>
  );
}
