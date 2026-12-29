import { useDeferredValue, useState } from "react";
import { useInfiniteQuery } from "@tanstack/react-query";
import { useSearchParams } from "react-router-dom";
import DataPageShell from "@/components/DataPageShell";
import FilingLinks from "@/components/links/FilingLinks";
import ChangesTable from "@/components/large-holders/ChangesTable";
import WeekLargest from "@/components/large-holders/WeekLargest";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { LoadingNotice } from "@/components/ui/loading-notice";
import SectionHeader from "@/components/ui/section-header";
import { Skeleton } from "@/components/ui/skeleton";
import { loadChanges, PAGE_SIZE, type SideFilter, type WhoFilter } from "@/lib/large-holders";

const FAQ = [
  { q: "What is a Regulation 29 disclosure?", a: "A rule from SEBI, the market regulator. A holder who reaches 5% of a listed company must tell the company and the exchange within two working days. Holders acting together are counted as one." },
  { q: "When is a second filing needed?", a: "Once a holder has 5% or more, each further purchase or sale that moves the stake by 2% or more must be filed, even if it takes the stake below 5%. Some filings report smaller moves. They are shown as filed." },
  { q: "Why are some holders not named?", a: "This page does not name private people or family trusts. Where a name cannot be told apart from a person's name, it is treated as a person's. The linked filing is the exchange's own document." },
  { q: "How is the stake before worked out?", a: "It is the filed stake after the change, less the shares bought or plus the shares sold. It is shown only when the filing gives both figures. Holders filing together can report in different ways, so read the filing for the full account." },
];
const SIDES: [SideFilter, string][] = [["all", "All changes"], ["bought", "Bought"], ["sold", "Sold"]];
const WHO: [WhoFilter, string][] = [["all", "All holders"], ["promoters", "Promoters"], ["others", "Others"]];

function Choice<T extends string>({ label, options, value, onPick }: { label: string; options: readonly [T, string][]; value: T; onPick: (v: T) => void }) {
  return (
    <div role="group" aria-label={label} className="flex flex-wrap gap-2">
      {options.map(([v, text]) => <Button key={v} variant={v === value ? "default" : "outline"} aria-pressed={v === value} className="min-h-11" onClick={() => onPick(v)}>{text}</Button>)}
    </div>
  );
}

/** /large-holders: who crossed 5% of a company or moved by 2% or more, as filed with NSE. */
export default function LargeHoldersPage() {
  const [params] = useSearchParams();
  const [side, setSide] = useState<SideFilter>("all");
  const [who, setWho] = useState<WhoFilter>("all");
  const [typed, setTyped] = useState(params.get("company") ?? "");
  const company = useDeferredValue(typed);
  const list = useInfiniteQuery({
    queryKey: ["large-holders", side, who, company],
    queryFn: ({ pageParam }) => loadChanges({ side, who, company }, pageParam),
    initialPageParam: 0,
    getNextPageParam: (last, all) => (last.length === PAGE_SIZE ? all.length : undefined),
    staleTime: 30 * 60_000,
  });
  const rows = list.data?.pages.flat() ?? [];
  const state = list.isPending ? "loading" : list.isError ? "error" : rows.length === 0 && side === "all" && who === "all" && !company ? "empty" : "ready";

  return (
    <DataPageShell
      path="/large-holders" title="Large holders: who bought or sold" crumb="Large holders" faq={FAQ}
      seoTitle="Large Shareholder Changes: SEBI 5% and 2% Filings"
      seoDescription="Companies, funds and promoters that crossed 5% of a listed company or moved their stake by 2% or more, as filed with NSE, with the stake before and after."
      description="Filings made to NSE when a holder reaches 5% of a company, or later moves by 2% or more. Newest first."
    >
      <div data-list-state={state}>
        <p className="max-w-prose leading-relaxed">A holder is a person or an organisation that owns shares. A promoter is a founder or group that controls the company. A point is one per cent of the company: a stake that goes from 6% to 9% has moved by 3 points.</p>
        <WeekLargest />
        <section aria-labelledby="all-filings" className="mt-10">
          <SectionHeader compact id="all-filings" title="All filings" description="Source: NSE, Regulation 29 disclosures under SEBI's takeover rules." />
          <div className="mt-4 flex flex-col gap-3 lg:flex-row lg:flex-wrap lg:items-center">
            <Choice<SideFilter> label="Bought or sold" options={SIDES} value={side} onPick={setSide} />
            <Choice<WhoFilter> label="Kind of holder" options={WHO} value={who} onPick={setWho} />
            <input
              type="search" value={typed} onChange={(e) => setTyped(e.target.value)} aria-label="Search by company name or symbol" placeholder="Search a company"
              className="min-h-11 w-full rounded-md border border-input bg-background px-3 text-sm lg:ml-auto lg:w-72"
            />
          </div>
          <div className="mt-4 min-h-[36rem]">
            {list.isPending && <><LoadingNotice label="Loading the filings" /><Skeleton className="mt-4 h-96 w-full" /></>}
            {list.isError && <Card className="p-6 text-sm text-muted-foreground">The filings could not be loaded. Please try again shortly.</Card>}
            {state === "empty" && <Card className="p-6 text-sm text-muted-foreground">No filings are held yet. Please try again tomorrow.</Card>}
            {state === "ready" && rows.length === 0 && <Card className="p-6 text-sm text-muted-foreground">No filing matches this choice.</Card>}
            {rows.length > 0 && <ChangesTable rows={rows} caption="Large holders' filings, newest first" />}
          </div>
          {list.hasNextPage && <Button variant="outline" className="mt-4 min-h-11" disabled={list.isFetchingNextPage} onClick={() => void list.fetchNextPage()}>Show more filings</Button>}
        </section>
        <FilingLinks here="/large-holders" />
        <p className="mt-10 rounded-md bg-muted/50 px-4 py-3 text-xs text-muted-foreground">
          Figures are as filed by the holder. A figure the filing does not give is left out. For information only, not investment advice.
        </p>
      </div>
    </DataPageShell>
  );
}
