import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import DataPageShell from "@/components/DataPageShell";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { segmentItem, segmentTrack } from "@/components/ui/segmented";
import { EmptyState } from "@/components/markets/chart-kit";
import { PARTY_WINDOWS, fetchPartyLeaders, rupeesAsCrore, type PartyWindow } from "@/lib/deal-parties";
import { shortDate } from "@/lib/market-data";

const STALE_MS = 10 * 60_000;
const SEARCH_DEBOUNCE_MS = 300;
const tone = (v: number) => (v > 0 ? "text-secondary" : v < 0 ? "text-destructive" : "");
const signed = (rupees: number) => `${rupees > 0 ? "+" : rupees < 0 ? "−" : ""}${rupeesAsCrore(Math.abs(rupees))}`;

/** /bulk-block-deals/investors: the clients behind NSE and BSE bulk and block deals, ranked by value traded. */
export default function InvestorDealsIndexPage() {
  const [win, setWin] = useState<PartyWindow>("30d");
  const [term, setTerm] = useState("");
  const [query, setQuery] = useState("");
  useEffect(() => {
    const id = setTimeout(() => setQuery(term), SEARCH_DEBOUNCE_MS);
    return () => clearTimeout(id);
  }, [term]);
  const days = PARTY_WINDOWS.find((w) => w.id === win)!.days;
  const q = useQuery({ queryKey: ["party-leaders", win, query.trim()], queryFn: () => fetchPartyLeaders(days, query), placeholderData: keepPreviousData, staleTime: STALE_MS });
  const rows = q.data ?? [];

  return (
    <DataPageShell
      seoTitle="Bulk and Block Deal Investors: Most Active Clients"
      seoDescription="The clients behind NSE and BSE bulk and block deals, ranked by value traded over 30 days, 90 days or all time. Search a name to see every deal."
      path="/bulk-block-deals/investors" title="Investors in bulk and block deals" crumb="Investors" trail={[{ name: "Bulk & Block Deals", url: "/bulk-block-deals" }]}
      description="Who trades the large deals: funds, firms and individuals ranked by value traded. Select a name to see all of its deals."
    >
      <div className="mb-4 flex flex-wrap items-end gap-x-5 gap-y-3" data-list-state={q.isPending ? "loading" : "ready"}>
        <div className="flex flex-col gap-1">
          <span className="text-xs font-medium text-muted-foreground" aria-hidden="true">Period</span>
          <div role="group" aria-label="Period" className={segmentTrack}>
            {PARTY_WINDOWS.map((w) => <button key={w.id} type="button" aria-pressed={win === w.id} onClick={() => setWin(w.id)} className={segmentItem(win === w.id)}>{w.label}</button>)}
          </div>
        </div>
        <div className="flex w-full flex-col gap-1 sm:w-80">
          <label htmlFor="party-search" className="text-xs font-medium text-muted-foreground">Search an investor</label>
          <Input id="party-search" type="search" value={term} onChange={(e) => setTerm(e.target.value)} placeholder="e.g. HDFC Mutual Fund" maxLength={60} autoComplete="off" className="h-11 md:h-10" />
        </div>
      </div>

      {q.isPending ? <Skeleton className="h-[28rem] w-full" /> : q.isError ? (
        <Card className="p-6 text-center text-sm text-muted-foreground">The investor list could not be loaded right now.</Card>
      ) : rows.length === 0 ? (
        <EmptyState text="No investor matches. Try a shorter name or a longer period." />
      ) : (
        <Card className="max-h-[75vh] overflow-auto p-0">
          <table className="data-table w-full min-w-[48rem] text-sm tabular-nums">
            <caption className="sr-only">Investors ranked by value traded in bulk and block deals, {PARTY_WINDOWS.find((w) => w.id === win)!.label}</caption>
            <thead><tr>
              <th scope="col" className="px-3 text-left">#</th><th scope="col" className="px-3 text-left">Investor</th>
              <th scope="col" className="num">Deals</th><th scope="col" className="num">Stocks</th>
              <th scope="col" className="num">Traded (₹ cr)</th><th scope="col" className="num">Net (₹ cr)</th><th scope="col" className="px-3 text-left">Last deal</th>
            </tr></thead>
            <tbody>
              {rows.map((r, i) => (
                <tr key={r.party_key}>
                  <td className="px-3 text-muted-foreground">{i + 1}</td>
                  <th scope="row" className="max-w-[24rem] truncate px-3 text-left font-normal" title={r.display_name}>
                    <Link to={`/bulk-block-deals/investor/${r.slug}`} className="font-medium hover:text-secondary hover:underline underline-offset-2">{r.display_name}</Link>
                  </th>
                  <td className="num">{r.deals.toLocaleString("en-IN")}</td><td className="num">{r.stocks.toLocaleString("en-IN")}</td>
                  <td className="num font-medium">{rupeesAsCrore(r.gross_value)}</td>
                  <td className={`num ${tone(r.net_value)}`}>{signed(r.net_value)}</td>
                  <td className="whitespace-nowrap px-3 text-muted-foreground">{shortDate(r.last_date)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </Card>
      )}
      <p className="mt-4 text-xs text-muted-foreground">
        Traded is bought plus sold, quantity times price, from NSE and BSE bulk and block deal disclosures; net is bought less sold. Spelling variants of one name are grouped. Information only, not investment advice.
        See <Link to="/bulk-block-deals" className="underline underline-offset-4 hover:text-secondary">all bulk and block deals</Link>.
      </p>
    </DataPageShell>
  );
}
