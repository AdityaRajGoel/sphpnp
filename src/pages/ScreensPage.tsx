import { useMemo, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { ArrowRight } from "lucide-react";
import DataPageShell from "@/components/DataPageShell";
import DownloadCsv, { type CsvColumn } from "@/components/DownloadCsv";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { EmptyState } from "@/components/markets/chart-kit";
import { shortDate } from "@/lib/market-data";
import { isPrerender } from "@/lib/prerender";
import { MAX_ROWS, SCREENS, SCREEN_GROUPS, screenById, type ScreenDef, type ScreenRow } from "@/lib/screens";
import NotFound from "@/pages/NotFound";
import { AutoTerm } from "@/components/ui/term";
import { INDEX_SYMBOLS } from "@/lib/fo-contracts";

const STALE_MS = 10 * 60_000;
const PREVIEW_ROWS = 5;
const countLabel = (n: number) => (n >= MAX_ROWS ? `${MAX_ROWS}+` : n.toLocaleString("en-IN"));

/** The gallery runs every list at once, so its captured page leaves them out; a screen's own page is captured with its rows. */
function useScreen(def: ScreenDef, capture = false) {
  const qc = useQueryClient();
  return useQuery({ queryKey: ["screen", def.id], queryFn: () => def.load(qc), staleTime: STALE_MS, enabled: capture || !isPrerender() });
}

/** An index future is a row in the open-interest screens too, and has no stock page. */
const stockLink = (r: ScreenRow, className: string) => (r.symbol && !INDEX_SYMBOLS.has(r.symbol) ? <Link to={`/stock/${encodeURIComponent(r.symbol)}`} className={className}>{r.symbol}</Link> : <span className={className}>{r.name ?? r.symbol}</span>);

function ScreenCard({ def }: { def: ScreenDef }) {
  const q = useScreen(def);
  const rows = q.data?.rows ?? [];
  return (
    <Card className="flex flex-col p-4">
      <h3 className="text-base font-semibold leading-snug"><Link to={`/screens/${def.id}`} className="hover:text-secondary hover:underline underline-offset-2">{def.title}</Link></h3>
      <p className="mt-1 text-xs leading-relaxed text-muted-foreground">{def.rule}</p>
      <div className="mt-3 text-2xl font-bold tabular-nums">{q.isLoading ? "…" : q.isError ? "—" : countLabel(rows.length)}<span className="ml-1.5 text-xs font-normal text-muted-foreground">{q.data?.asOf ? `as of ${shortDate(q.data.asOf)}` : ""}</span></div>
      <div className="mt-2 min-h-[7.5rem] flex-1">
        {q.isLoading ? <Skeleton className="h-28 w-full" /> : q.isError ? <p className="text-xs text-muted-foreground">Could not load this list. Try again shortly.</p> : rows.length === 0 ? <p className="text-xs text-muted-foreground">No stocks meet this rule right now.</p> : (
          <ul className="divide-y divide-border/60 text-sm">
            {rows.slice(0, PREVIEW_ROWS).map((r) => (
              <li key={`${r.symbol}-${r.name}-${r.detail}`} className="relative flex items-baseline justify-between gap-3 py-1.5">
                {stockLink(r, "row-link min-w-0 truncate font-medium hover:text-secondary hover:underline underline-offset-2")}
                <span className="shrink-0 tabular-nums text-muted-foreground">{r.display}</span>
              </li>
            ))}
          </ul>
        )}
      </div>
      <Link to={`/screens/${def.id}`} className="mt-3 inline-flex min-h-11 items-center gap-1 text-sm font-medium text-secondary underline-offset-2 hover:underline md:min-h-0">Full table<ArrowRight className="h-4 w-4" aria-hidden="true" /></Link>
    </Card>
  );
}

const FAQ_ITEMS = [
  { q: "Are these recommendations?", a: "No. Each list applies one stated rule to published data, such as exchange filings or end-of-day prices, and shows what meets it. A stock appearing on a list is a fact about the data, not a view on the company or its share price. Rajat Finance does not give investment advice." },
  { q: "How current is the data?", a: "Each card shows the date of the underlying data. Promoter, FII, DII, pledge and results lists change once a quarter when companies file, and the dividend list once a year; price, deal and derivative lists update after each trading day." },
  { q: "Why do some lists stop at 200?", a: "Each list keeps at most 200 rows, ordered as its rule says, to stay quick to load. The count shows 200+ when a list is longer." },
];

function Gallery() {
  return (
    <DataPageShell
      path="/screens" crumb="Screens"
      seoTitle="NSE Stock Screens: Promoter, Pledge, 52-Week High"
      seoDescription="Named lists of NSE stocks from public data, each with its rule in plain words: promoter, FII and DII holding, orders, results, dividends, delivery, 52-week highs, deals and F&O interest."
      title="Stock screens by metric and disclosure"
      description={`${SCREENS.length} lists, each one rule applied to published data and shown as it is. Open a card for the full table and a CSV download.`}
      faq={FAQ_ITEMS}
    >
      {SCREEN_GROUPS.map((g) => (
        <section key={g} className="mb-8" aria-labelledby={`g-${g}`}>
          <h2 id={`g-${g}`} className="mb-3 text-xl font-semibold">{g}</h2>
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">{SCREENS.filter((s) => s.group === g).map((s) => <ScreenCard key={s.id} def={s} />)}</div>
        </section>
      ))}
      <p className="text-xs text-muted-foreground">Credit-rating changes are not listed yet. Rules apply to NSE-listed stocks and are not a ranking.</p>
    </DataPageShell>
  );
}

const CSV_COLUMNS = (def: ScreenDef): CsvColumn<ScreenRow>[] => [
  { header: "Symbol", value: (r) => r.symbol }, { header: "Company", value: (r) => r.name }, { header: def.metricLabel, value: (r) => r.metric }, { header: "Detail", value: (r) => r.detail },
];

function Detail({ def }: { def: ScreenDef }) {
  const q = useScreen(def, true);
  const [search, setSearch] = useState("");
  const rows = useMemo(() => {
    const t = search.trim().toLowerCase();
    return (q.data?.rows ?? []).filter((r) => !t || r.symbol.toLowerCase().includes(t) || (r.name ?? "").toLowerCase().includes(t));
  }, [q.data, search]);
  return (
    <DataPageShell
      path={`/screens/${def.id}`} crumb={def.title}
      seoTitle={def.seoTitle ?? `${def.title}: NSE Stock Screen`} seoDescription={`${def.title}. ${def.rule}`}
      title={def.title} description={def.rule}
      actions={<DownloadCsv rows={rows} columns={CSV_COLUMNS(def)} filename={`screen-${def.id}`} />}
    >
      <div data-list-state={q.isSuccess ? "ready" : "loading"} className="mb-4 flex flex-wrap items-center gap-3">
        <Input value={search} onChange={(e) => setSearch(e.target.value.slice(0, 30))} placeholder="Search symbol or company" aria-label="Search symbol or company" className="h-11 w-60 md:h-9" />
        <p className="text-xs text-muted-foreground">{q.data?.asOf ? `Data as of ${shortDate(q.data.asOf)} · ` : ""}{rows.length.toLocaleString("en-IN")} shown{(q.data?.rows.length ?? 0) >= MAX_ROWS ? ` (list capped at ${MAX_ROWS})` : ""} · Source: {def.source}</p>
        {def.related && <Link to={def.related.to} className="ml-auto inline-flex items-center gap-1 text-sm font-medium text-secondary underline-offset-2 hover:underline">{def.related.label}<ArrowRight className="h-4 w-4" aria-hidden="true" /></Link>}
      </div>
      {q.isLoading ? <Skeleton className="h-64 w-full" /> : q.isError ? <EmptyState text="This list could not be loaded. Please refresh in a moment." /> : rows.length === 0 ? <EmptyState text="No stocks meet this rule right now." /> : (
        <Card className="overflow-x-auto p-0">
          <table aria-label={def.title} className="stack-table w-full text-sm">
            <thead className="bg-muted/40 text-muted-foreground">
              <tr>
                <th scope="col" className="px-4 py-2.5 text-left font-medium">Stock</th>
                <th scope="col" className="px-3 py-2.5 text-right font-medium"><AutoTerm>{def.metricLabel}</AutoTerm></th>
                <th scope="col" className="px-4 py-2.5 text-left font-medium">Detail</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <tr key={`${r.symbol}-${r.name}-${r.detail}`} className="border-t hover:bg-muted/30">
                  <th scope="row" className="px-4 py-2 text-left font-normal">
                    {stockLink(r, "font-semibold hover:text-secondary hover:underline underline-offset-2")}
                    {r.name && r.symbol && <div className="max-w-[16rem] truncate text-xs text-muted-foreground">{r.name}</div>}
                  </th>
                  <td data-label={def.metricLabel} className="whitespace-nowrap px-3 py-2 text-right tabular-nums">{r.display}</td>
                  <td className="stack-wide min-w-48 px-4 py-2 text-muted-foreground">{r.detail}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </Card>
      )}
      <p className="mt-6 text-sm"><Link to="/screens" className="font-medium text-secondary underline-offset-2 hover:underline">All screens</Link></p>
    </DataPageShell>
  );
}

export default function ScreensPage() {
  const { id } = useParams();
  if (!id) return <Gallery />;
  const def = screenById(id);
  return def ? <Detail def={def} /> : <NotFound />;
}
