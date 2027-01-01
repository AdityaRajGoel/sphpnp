import { useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { Loaded } from "@/components/economy/parts";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { signedPercent } from "@/lib/format-market";
import { indexSpans, loadIndexSpans, rankSpans, SPANS, type SpanId } from "@/lib/index-spans";
import { shortDate } from "@/lib/market-data";
import { INDEX_NAMES, listSlug, storedName } from "@/lib/market-lists";
import { isPrerender } from "@/lib/prerender";

const PAGES = new Map(INDEX_NAMES.map((n) => [storedName(n).toLowerCase(), `/indices/${listSlug(n)}`]));
const tone = (v: number | null) => (v === null ? "text-muted-foreground" : v >= 0 ? "text-gain" : "text-destructive");

/** /indices: every NSE share index over three months to ten years. Most have no page of their own here. */
export default function IndexSpansSection() {
  const live = !isPrerender();
  const [sort, setSort] = useState<SpanId>("1y");
  const [typed, setTyped] = useState("");
  const query = useQuery({ queryKey: ["index-spans"], queryFn: loadIndexSpans, staleTime: 60 * 60_000, enabled: live });
  const all = useMemo(() => indexSpans(query.data ?? []), [query.data]);
  const rows = rankSpans(all, sort, typed);
  const end = query.data?.[0]?.month_end;
  return (
    <section aria-labelledby="longer-periods" className="mt-10">
      <h2 id="longer-periods" className="text-h3">Every NSE index over longer periods</h2>
      <p className="mt-2 text-sm text-muted-foreground">{end ? `Up to ${shortDate(end)}, the last month end. ` : ""}Changes over more than a year are yearly rates. Dividends are left out.</p>
      <div className="mt-3">
        <Loaded live={live} query={query} empty={all.length === 0} emptyText="The longer history is not available right now." height="h-[32rem]">
          <label htmlFor="index-name" className="sr-only">Find an index by name</label>
          <Input id="index-name" type="search" value={typed} onChange={(e) => setTyped(e.target.value)} placeholder="Find an index: defence, quality, bank" className="mb-3 max-w-sm" />
          <p role="status" className="mb-2 text-sm text-muted-foreground">{rows.length} {rows.length === 1 ? "index" : "indices"}, largest change over {SPANS.find((s) => s.id === sort)!.label} first.</p>
          {rows.length === 0 ? <p className="text-sm text-muted-foreground">No NSE index has that in its name.</p> : (
            <Card className="max-h-[70vh] overflow-auto p-0 [contain:paint]" tabIndex={0} role="group" aria-label="NSE indices over longer periods, scrolls">
              <table className="w-full min-w-[46rem] text-sm tabular-nums">
                <caption className="sr-only">Change of each NSE index over three months to ten years. Select a period to sort by it.</caption>
                <thead className="sticky top-0 z-[2]"><tr className="bg-muted">
                  <th scope="col" className="sticky left-0 z-[3] w-44 bg-muted p-3 text-left font-medium sm:w-auto">Index</th>
                  {SPANS.map((s) => (
                    <th key={s.id} scope="col" aria-sort={sort === s.id ? "descending" : undefined} className="px-1 py-1 text-right font-medium">
                      <button type="button" onClick={() => setSort(s.id)} className={`min-h-11 w-full whitespace-nowrap rounded px-2 text-right hover:text-secondary md:min-h-9 ${sort === s.id ? "font-semibold underline underline-offset-4" : ""}`}>
                        {s.label}{s.years > 1 && <span className="block text-[0.7rem] font-normal leading-tight text-muted-foreground">a year</span>}
                      </button>
                    </th>
                  ))}
                </tr></thead>
                <tbody>{rows.map((r) => {
                  const page = PAGES.get(r.name.toLowerCase());
                  return (
                    <tr key={r.name} className="border-t">
                      <th scope="row" className="sticky left-0 z-[1] max-w-44 bg-card p-3 text-left font-normal sm:max-w-none">
                        {page ? <Link to={page} className="font-medium underline-offset-4 hover:text-secondary hover:underline">{r.name}</Link> : r.name}
                      </th>
                      {SPANS.map((s) => <td key={s.id} className={`p-3 text-right ${tone(r.changes[s.id])}`}>{r.changes[s.id] === null ? "—" : signedPercent(r.changes[s.id]!, 1)}</td>)}
                    </tr>
                  );
                })}</tbody>
              </table>
            </Card>
          )}
          <p className="mt-2 text-xs text-muted-foreground">From NSE&apos;s daily index files. A dash means the index was not in NSE&apos;s file that long ago. Past changes do not say what comes next.</p>
        </Loaded>
      </div>
    </section>
  );
}
