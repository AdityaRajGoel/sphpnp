import { useQuery } from "@tanstack/react-query";
import { Link } from "react-router-dom";
import { latestIndexValuations, shortDate, type IndexValuation } from "@/lib/market-data";

const ROWS = ["NIFTY 50", "NIFTY BANK", "NIFTY NEXT 50", "NIFTY MIDCAP 100", "NIFTY SMALLCAP 100", "NIFTY IT", "NIFTY FMCG", "NIFTY PHARMA", "NIFTY AUTO"];
const LABEL: Record<string, string> = {
  "NIFTY 50": "Nifty 50", "NIFTY BANK": "Nifty Bank", "NIFTY NEXT 50": "Nifty Next 50", "NIFTY MIDCAP 100": "Nifty Midcap 100",
  "NIFTY SMALLCAP 100": "Nifty Smallcap 100", "NIFTY IT": "Nifty IT", "NIFTY FMCG": "Nifty FMCG", "NIFTY PHARMA": "Nifty Pharma", "NIFTY AUTO": "Nifty Auto",
};

const fmt = (v: number | null, d = 2) => (v === null ? "–" : v.toLocaleString("en-IN", { minimumFractionDigits: d, maximumFractionDigits: d }));

/**
 * The masthead's picture: the evening close as a printed sheet. Real rows from
 * index_valuation_daily (close, change, P/E, P/B, yield), set like the market page of a
 * paper. It is the product's own interface, so it carries data-ui.
 */
export default function MarketSheet() {
  const { data, isLoading } = useQuery({ queryKey: ["home-market-sheet"], queryFn: latestIndexValuations, staleTime: 5 * 60_000 });
  const rows: IndexValuation[] = (data ?? [])
    .filter((r) => ROWS.includes(r.index_name.toUpperCase()))
    .sort((a, b) => ROWS.indexOf(a.index_name.toUpperCase()) - ROWS.indexOf(b.index_name.toUpperCase()));
  const asOf = rows[0]?.trade_date ?? null;

  return (
    <div data-ui className="flex h-full flex-col bg-card border border-border/60 text-card-foreground">
      <div className="flex items-baseline justify-between gap-4 px-6 pb-3 pt-6 md:px-8">
        <h2 className="font-heading text-[1.75rem] leading-tight">The close{asOf ? `, ${shortDate(asOf)}` : ""}</h2>
        <Link to="/indices" className="text-sm font-medium text-secondary underline-offset-4 hover:underline">All 22 indices</Link>
      </div>
      <table className="w-full font-sans text-[0.9375rem] tabular-nums">
        <caption className="sr-only">Index closing levels, daily change and valuation</caption>
        <thead>
          <tr className="text-left text-[0.8125rem] text-muted-foreground">
            <th scope="col" className="px-6 py-2 font-normal md:px-8">Index</th>
            <th scope="col" className="px-3 py-2 text-right font-normal">Close</th>
            <th scope="col" className="px-3 py-2 text-right font-normal">Change</th>
            <th scope="col" className="hidden px-3 py-2 text-right font-normal sm:table-cell">P/E</th>
            <th scope="col" className="hidden px-6 py-2 text-right font-normal sm:table-cell md:px-8">Yield</th>
          </tr>
        </thead>
        <tbody>
          {isLoading &&
            ROWS.slice(0, 7).map((r) => (
              <tr key={r} className="odd:bg-muted/40">
                <td className="px-6 py-3 md:px-8" colSpan={5}>
                  <span className="block h-4 w-40 animate-pulse bg-muted" />
                </td>
              </tr>
            ))}
          {rows.map((r) => (
            <tr key={r.index_name} className="odd:bg-muted/40">
              <th scope="row" className="px-6 py-3 text-left font-medium md:px-8">
                <Link to={`/indices/${r.index_name.toLowerCase().replace(/\s+/g, "-")}`} className="hover:text-secondary">
                  {LABEL[r.index_name.toUpperCase()] ?? r.index_name}
                </Link>
              </th>
              <td className="px-3 py-3 text-right">{fmt(r.close)}</td>
              <td className={`px-3 py-3 text-right ${r.change_pct === null ? "" : r.change_pct >= 0 ? "text-gain" : "text-destructive"}`}>
                {r.change_pct === null ? "–" : `${r.change_pct >= 0 ? "+" : ""}${fmt(r.change_pct)}%`}
              </td>
              <td className="hidden px-3 py-3 text-right sm:table-cell">{fmt(r.pe, 1)}</td>
              <td className="hidden px-6 py-3 text-right sm:table-cell md:px-8">{r.div_yield === null ? "–" : `${fmt(r.div_yield)}%`}</td>
            </tr>
          ))}
          {!isLoading && rows.length === 0 && (
            <tr>
              <td colSpan={5} className="px-6 py-6 text-muted-foreground md:px-8">The closing sheet is published after the market shuts at 15:30.</td>
            </tr>
          )}
        </tbody>
      </table>
    </div>
  );
}
