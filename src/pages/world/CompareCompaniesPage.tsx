import { useEffect, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { X } from "lucide-react";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { SectionHeading } from "@/components/markets/chart-kit";
import CalendarYears, { rupeeYears } from "@/components/world/CalendarYears";
import LakhGrowth from "@/components/world/LakhGrowth";
import LongReturns from "@/components/world/LongReturns";
import { STOCK_COLUMNS } from "@/components/world/StocksTable";
import WorldPage from "@/components/world/WorldPage";
import { NIFTY, getBenchmarks } from "@/lib/world-instruments";
import { listStocks, marketLabel, sectorName, stockHref, stocksBySymbol, type ListedStock, type StockColumn } from "@/lib/world-stocks";

const MOST = 4;
const HOUR = 60 * 60_000;
const TYPING_MS = 300;
/** Shown until the reader picks their own, so the page explains itself. */
const START = ["AAPL", "MSFT", "GOOGL"];
const ROWS: StockColumn[] = ["price", "cap", "day", "year", "high", "pe", "pb", "yield", "growth", "margin", "roe", "debt", "turnover", "results"];

/** Finds a company and adds it. A plain list of buttons under the box: arrow keys and Tab both reach it. */
function AddCompany({ chosen, onAdd }: { chosen: string[]; onAdd: (symbol: string) => void }) {
  const [text, setText] = useState("");
  const [search, setSearch] = useState("");
  useEffect(() => {
    const timer = setTimeout(() => setSearch(text.trim()), TYPING_MS);
    return () => clearTimeout(timer);
  }, [text]);
  const found = useQuery({ queryKey: ["world-find", search], queryFn: () => listStocks({ search, sort: "cap_usd", count: 8 }), enabled: search.length > 1, staleTime: HOUR });
  const matches = (found.data?.rows ?? []).filter((s) => !chosen.includes(s.symbol));
  if (chosen.length >= MOST) return <p className="text-sm text-muted-foreground">Four is the most that fit side by side. Remove one to add another.</p>;
  return (
    <div className="max-w-md">
      <label htmlFor="add-company" className="text-sm font-medium">Add a company</label>
      <Input id="add-company" type="search" autoComplete="off" placeholder="Name or ticker, such as Toyota or NVDA" value={text} onChange={(e) => setText(e.target.value)} className="mt-1.5 h-11" />
      {search.length > 1 && found.data && (
        <Card className="mt-2 overflow-hidden p-0" role="status">
          {matches.length === 0 ? <p className="px-4 py-3 text-sm text-muted-foreground">No company found for “{search}”.</p> : (
            <ul className="divide-y">
              {matches.map((s) => (
                <li key={s.symbol}><button type="button" onClick={() => { onAdd(s.symbol); setText(""); }} className="flex min-h-11 w-full items-center justify-between gap-3 px-4 py-2 text-left text-sm hover:bg-muted/50"><span className="font-medium">{s.name}</span><span className="text-xs text-muted-foreground">{s.symbol} · {marketLabel(s.market)}</span></button></li>
              ))}
            </ul>
          )}
        </Card>
      )}
    </div>
  );
}

function Figures({ stocks, onRemove }: { stocks: ListedStock[]; onRemove: (symbol: string) => void }) {
  return (
    <Card tabIndex={0} role="region" aria-label="Companies side by side" className="overflow-x-auto p-0">
      <table className="w-full table-fixed text-sm" style={{ minWidth: `${9 + stocks.length * 9}rem` }}>
        <caption className="sr-only">{stocks.map((s) => s.name).join(", ")} side by side</caption>
        <thead className="bg-muted/40">
          <tr>
            <th scope="col" className="sticky left-0 w-36 bg-muted px-3 py-3 text-left font-medium text-muted-foreground sm:w-44 sm:px-4">Figure</th>
            {stocks.map((s) => (
              <th key={s.symbol} scope="col" className="px-3 py-3 text-right align-top font-medium sm:px-4">
                <Link to={stockHref(s)} className="font-semibold underline-offset-4 hover:text-secondary hover:underline">{s.name}</Link>
                <span className="block text-xs font-normal text-muted-foreground">{s.symbol} · {marketLabel(s.market)}</span>
                <span className="block text-xs font-normal text-muted-foreground">{sectorName(s.sector)}</span>
                {stocks.length > 1 && <button type="button" aria-label={`Remove ${s.name}`} onClick={() => onRemove(s.symbol)} className="-mr-2 mt-1 inline-flex min-h-8 items-center gap-1 rounded px-2 text-xs text-muted-foreground hover:text-foreground"><X className="h-3 w-3" aria-hidden /> Remove</button>}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {ROWS.map((key) => {
            const c = STOCK_COLUMNS[key];
            return (
              <tr key={key} className="border-t">
                <th scope="row" title={c.title} className="sticky left-0 bg-card px-3 py-2 text-left font-normal text-muted-foreground sm:px-4">{c.label}</th>
                {stocks.map((s) => <td key={s.symbol} className={`px-3 py-2 text-right font-medium tabular-nums sm:px-4 [&_span]:ml-0 [&_span]:block ${c.tone?.(s) ?? ""}`}>{c.cell(s)}</td>)}
              </tr>
            );
          })}
        </tbody>
      </table>
    </Card>
  );
}

/** What each did over one month to ten years, year by year, and to ₹1 lakh. All in rupees, the one currency they share. */
function History({ stocks }: { stocks: ListedStock[] }) {
  const symbols = [...stocks.map((s) => s.symbol), NIFTY];
  const { data } = useQuery({ queryKey: ["world-benchmarks", ...symbols], queryFn: () => getBenchmarks(symbols), staleTime: HOUR });
  const lines = symbols.flatMap((symbol) => {
    const row = data?.find((r) => r.symbol === symbol);
    return row ? [{ symbol, name: symbol === NIFTY ? "Nifty 50" : stocks.find((s) => s.symbol === symbol)!.name, row }] : [];
  });
  const own = lines.filter((l) => l.symbol !== NIFTY);
  if (own.length === 0) return null;
  const growth = lines.flatMap((l) => (l.row.growth ? [{ name: l.name, growth: l.row.growth }] : []));
  return (
    <>
      <section aria-labelledby="returns" className="mt-12 scroll-mt-28">
        <SectionHeading id="returns" title="Returns in rupees" subtitle="The share's move and its currency's together." />
        <div className="mt-4"><LongReturns caption="Returns in rupees over one month to ten years" lines={lines.map((l) => ({ name: l.name, returns: l.symbol === NIFTY ? l.row.returns : l.row.inr ?? l.row.returns, own: l.symbol !== NIFTY }))} /></div>
      </section>
      <div className="mt-12 grid gap-x-8 gap-y-12 lg:grid-cols-[1fr_1.35fr] [&>*]:min-w-0">
        <section aria-labelledby="years" className="scroll-mt-28">
          <SectionHeading id="years" title="Year by year" subtitle="In rupees." />
          <div className="mt-4"><CalendarYears caption="Change in each calendar year, in rupees" columns={own.map((l) => ({ name: l.name, values: rupeeYears(l.row.years ?? []) }))} points={false} neutral={false} /></div>
        </section>
        {growth.length > 1 && (
          <section aria-labelledby="growth" className="scroll-mt-28">
            <SectionHeading id="growth" title="What ₹1 lakh became" subtitle="From the first month all of them have." />
            <div className="mt-4"><LakhGrowth lines={growth} /></div>
          </section>
        )}
      </div>
    </>
  );
}

/** /global-markets/compare-companies - up to four companies from any country side by side. The choice is in the address. */
export default function CompareCompaniesPage() {
  const [params, setParams] = useSearchParams();
  const asked = params.get("c")?.split(",").filter(Boolean).slice(0, MOST);
  const chosen = asked?.length ? asked : START;
  const choose = (symbols: string[]) => setParams({ c: symbols.join(",") }, { replace: true, preventScrollReset: true });
  const query = useQuery({ queryKey: ["world-compare-companies", ...chosen], queryFn: () => stocksBySymbol(chosen), staleTime: HOUR, placeholderData: (previous) => previous });
  const stocks = query.data ?? [];
  return (
    <WorldPage
      title="Compare companies"
      seoTitle="Compare Global Companies Side by Side in Rupees"
      description="Put up to four companies from any country side by side: price in rupees, market value, P/E, dividend yield, growth, margins, debt and ten years of returns."
      crumb="Compare companies"
      state={query.isLoading ? "loading" : stocks.length > 0 ? "ready" : "failed"}
    >
      <AddCompany chosen={chosen} onAdd={(symbol) => choose([...chosen, symbol])} />
      <div className="mt-6">
        {query.isLoading ? <Skeleton className="h-[36rem] w-full" /> : stocks.length === 0 ? (
          <Card className="p-8 text-center text-sm text-muted-foreground">{query.isError ? "The comparison could not be loaded. Please try again in a few minutes." : "None of these companies is on our list. Add one above."}</Card>
        ) : (
          <><Figures stocks={stocks} onRemove={(symbol) => choose(chosen.filter((s) => s !== symbol))} /><History stocks={stocks} /></>
        )}
      </div>
    </WorldPage>
  );
}
