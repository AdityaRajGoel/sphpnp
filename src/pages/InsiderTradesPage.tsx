import { useDeferredValue, useState } from "react";
import { useInfiniteQuery } from "@tanstack/react-query";
import { Link, useSearchParams } from "react-router-dom";
import DataPageShell from "@/components/DataPageShell";
import FilingLinks from "@/components/links/FilingLinks";
import TotalsSection from "@/components/insider-trades/TotalsSection";
import TradesTable from "@/components/insider-trades/TradesTable";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { LoadingNotice } from "@/components/ui/loading-notice";
import SectionHeader from "@/components/ui/section-header";
import { Skeleton } from "@/components/ui/skeleton";
import { dedupe, loadTrades, type KindFilter, type ModeFilter, type SideFilter, type TradeRow } from "@/lib/insider-trades-page";

const FAQ = [
  { q: "Who is an insider?", a: "Someone close enough to a company to know things before the public does. It includes promoters, who are the founders or group that control the company, and also directors, senior managers, some staff and their close family." },
  { q: "Is insider trading not illegal?", a: "Trading while holding important news that the public does not have is illegal. An insider may otherwise buy or sell, and must disclose it under SEBI's insider trading rules. These disclosed trades are the lawful kind." },
  { q: "Does buying or selling say where the price will go?", a: "No. People sell for many reasons, such as tax, a home, or spreading their money. They buy for many reasons too. This list records what happened and says nothing about the future." },
  { q: "Why are no names shown?", a: "Many of those who file are relatives or ordinary employees. This page shows only what kind of insider they are. The linked filing is the exchange's own document." },
];
const SIDES: [SideFilter, string][] = [["all", "Bought and sold"], ["bought", "Bought"], ["sold", "Sold"]];
const MODES: [ModeFilter, string][] = [["market", "Market trades only"], ["all", "Everything"]];
const KINDS: [KindFilter, string][] = [["all", "All insiders"], ["promoters", "Promoters"], ["directors", "Directors and senior managers"], ["staff", "Staff"], ["relatives", "Relatives"], ["others", "Trusts and others"]];

function Choice<T extends string>({ label, options, value, onPick }: { label: string; options: readonly [T, string][]; value: T; onPick: (v: T) => void }) {
  return (
    <div role="group" aria-label={label} className="flex flex-wrap gap-2">
      {options.map(([v, text]) => <Button key={v} variant={v === value ? "default" : "outline"} aria-pressed={v === value} className="h-auto min-h-11 whitespace-normal" onClick={() => onPick(v)}>{text}</Button>)}
    </div>
  );
}

/** /insider-trades: trades in a company's own shares by its promoters, directors and staff, as disclosed to NSE. */
export default function InsiderTradesPage() {
  const [params] = useSearchParams();
  const [side, setSide] = useState<SideFilter>("all");
  const [mode, setMode] = useState<ModeFilter>("market");
  const [kind, setKind] = useState<KindFilter>("all");
  const [typed, setTyped] = useState(params.get("company") ?? "");
  const company = useDeferredValue(typed);
  const list = useInfiniteQuery({
    queryKey: ["insider-trades", side, mode, kind, company],
    queryFn: ({ pageParam }) => loadTrades({ side, mode, kind, company }, pageParam),
    initialPageParam: 0,
    getNextPageParam: (last, all) => (last.more ? all.length : undefined),
    staleTime: 30 * 60_000,
  });
  const rows: TradeRow[] = dedupe(list.data?.pages.flatMap((p) => p.rows) ?? []);
  const untouched = side === "all" && mode === "market" && kind === "all" && !company;
  const state = list.isPending ? "loading" : list.isError ? "error" : rows.length === 0 && untouched ? "empty" : "ready";

  return (
    <DataPageShell
      path="/insider-trades" title="Insider trades: what company insiders bought and sold" crumb="Insider trades" faq={FAQ}
      seoTitle="Insider Trading Disclosures: Promoter Buy and Sell"
      seoDescription="Shares bought and sold by promoters, directors and staff in their own companies, as disclosed to NSE under SEBI rules, with 7 and 30 day totals."
      description="Trades in a company's own shares by its promoters, directors and staff, as disclosed to NSE."
    >
      <div data-list-state={state}>
        <div className="max-w-prose space-y-3 leading-relaxed">
          <p>An insider is someone close to a company, such as a promoter, a director or an employee. A promoter is a founder or group that controls the company. SEBI, the market regulator, requires many of their trades to be disclosed.</p>
          <p>These disclosed trades are lawful ones. People buy and sell for many reasons, so this list says nothing about where a price will go.</p>
          <p><Link to="/large-holders" className="inline-flex min-h-11 items-center underline decoration-border underline-offset-4 hover:text-secondary">See who crossed 5% of a company</Link></p>
        </div>
        <TotalsSection />
        <section aria-labelledby="all-trades" className="mt-10">
          <SectionHeader compact id="all-trades" title="Every disclosed trade" description="Source: NSE, disclosures under SEBI's insider trading rules. Newest filing first." />
          <div className="mt-4 flex flex-col gap-3">
            <Choice<SideFilter> label="Bought or sold" options={SIDES} value={side} onPick={setSide} />
            <Choice<ModeFilter> label="How the shares moved" options={MODES} value={mode} onPick={setMode} />
            <Choice<KindFilter> label="Kind of insider" options={KINDS} value={kind} onPick={setKind} />
            <input
              type="search" value={typed} onChange={(e) => setTyped(e.target.value)} aria-label="Search by company name or symbol" placeholder="Search a company"
              className="min-h-11 w-full rounded-md border border-input bg-background px-3 text-sm lg:w-72"
            />
          </div>
          <p className="mt-3 max-w-prose text-sm text-muted-foreground">
            {mode === "market"
              ? "A market trade is a purchase or sale on the exchange. Block deals, gifts, pledges and share options are under Everything."
              : "Everything includes off-market transfers, gifts, pledges (shares given as security for a loan) and share options. The filed type is shown under each."}
          </p>
          <div className="mt-4 min-h-[36rem]">
            {list.isPending && <><LoadingNotice label="Loading the trades" /><Skeleton className="mt-4 h-96 w-full" /></>}
            {list.isError && <Card className="p-6 text-sm text-muted-foreground">The trades could not be loaded. Please try again shortly.</Card>}
            {state === "empty" && <Card className="p-6 text-sm text-muted-foreground">No disclosures are held yet. Please try again tomorrow.</Card>}
            {state === "ready" && rows.length === 0 && <Card className="p-6 text-sm text-muted-foreground">No trade matches this choice.</Card>}
            {rows.length > 0 && <TradesTable rows={rows} />}
          </div>
          {list.hasNextPage && <Button variant="outline" className="mt-4 min-h-11" disabled={list.isFetchingNextPage} onClick={() => void list.fetchNextPage()}>Show more trades</Button>}
        </section>
        <FilingLinks here="/insider-trades" />
        <p className="mt-10 rounded-md bg-muted/50 px-4 py-3 text-xs text-muted-foreground">
          Figures are as filed. A figure the filing does not give is left out. For information only, not investment advice.
        </p>
      </div>
    </DataPageShell>
  );
}
