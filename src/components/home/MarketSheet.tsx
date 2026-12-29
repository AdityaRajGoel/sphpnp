import { useQuery } from "@tanstack/react-query";
import { Link } from "react-router-dom";
import { motion } from "motion/react";
import { latestIndexValuations, shortDate, type IndexValuation } from "@/lib/market-data";
import { INDEX_NAMES, indexPath } from "@/lib/market-lists";
import { useStagger } from "@/components/ui/stagger";
import Sparkline from "@/components/ui/sparkline";
import { ChangeChip, fmt, useIndexSparks } from "@/components/home/HomeHero";
import { AutoTerm } from "@/components/ui/term";

const ROWS = ["NIFTY 50", "NIFTY BANK", "NIFTY NEXT 50", "NIFTY MIDCAP 100", "NIFTY SMALLCAP 100", "NIFTY IT", "NIFTY FMCG", "NIFTY PHARMA", "NIFTY AUTO"];
const LABEL: Record<string, string> = {
  "NIFTY 50": "Nifty 50", "NIFTY BANK": "Nifty Bank", "NIFTY NEXT 50": "Nifty Next 50", "NIFTY MIDCAP 100": "Nifty Midcap 100",
  "NIFTY SMALLCAP 100": "Nifty Smallcap 100", "NIFTY IT": "Nifty IT", "NIFTY FMCG": "Nifty FMCG", "NIFTY PHARMA": "Nifty Pharma", "NIFTY AUTO": "Nifty Auto",
};

/**
 * The evening close as a dense table (terminal pattern): close, day change, a 6-week sparkline
 * and valuation, from index_valuation_daily. It is the product's own interface, so it carries data-ui.
 */
export default function MarketSheet() {
  const { data, isLoading } = useQuery({ queryKey: ["home-market-sheet"], queryFn: latestIndexValuations, staleTime: 5 * 60_000 });
  const sparks = useIndexSparks();
  const rows: IndexValuation[] = (data ?? [])
    .filter((r) => ROWS.includes(r.index_name.toUpperCase()))
    .sort((a, b) => ROWS.indexOf(a.index_name.toUpperCase()) - ROWS.indexOf(b.index_name.toUpperCase()));
  const asOf = rows[0]?.trade_date ?? null;
  const stagger = useStagger();

  return (
    <div data-ui className="surface flex h-full flex-col overflow-hidden rounded-surface border bg-card text-card-foreground">
      <div className="flex flex-wrap items-end justify-between gap-2 px-5 pb-3 pt-5 md:px-7 md:pt-6">
        <div>
          <h2 className="text-h3">Indices at the close{asOf ? `, ${shortDate(asOf)}` : ""}</h2>
          <p className="mt-0.5 text-sm text-muted-foreground">Each index is a basket of stocks. P/E is price ÷ earnings: how many years of profit the price pays for.</p>
        </div>
        <Link to="/indices" className="inline-flex min-h-11 items-center text-sm font-semibold text-secondary underline-offset-4 hover:underline md:min-h-0">{`All ${INDEX_NAMES.length} indices`}</Link>
      </div>
      <div className="overflow-x-auto">
        <table className="data-table w-full font-sans text-[0.9375rem] tabular-nums">
          <caption className="sr-only">Index closing levels, daily change, recent trend and valuation</caption>
          <thead>
            <tr className="text-left">
              <th scope="col" className="px-5 font-medium md:px-7">Index</th>
              <th scope="col" className="num px-3 font-medium">Close</th>
              <th scope="col" className="num px-3 font-medium">Today</th>
              <th scope="col" className="hidden px-3 text-right font-medium sm:table-cell">Last 6 weeks</th>
              <th scope="col" className="num hidden px-3 font-medium md:table-cell"><AutoTerm>P/E</AutoTerm></th>
              <th scope="col" className="num hidden px-5 font-medium md:table-cell md:px-7"><AutoTerm>Yield</AutoTerm></th>
            </tr>
          </thead>
          <motion.tbody {...stagger.parent}>
            {isLoading &&
              ROWS.slice(0, 7).map((r) => (
                <tr key={r}><td className="px-5 py-3 md:px-7" colSpan={6}><span className="skeleton block h-4 w-40 rounded" /></td></tr>
              ))}
            {rows.map((r) => {
              const label = LABEL[r.index_name.toUpperCase()] ?? r.index_name;
              return (
                <motion.tr key={r.index_name} {...stagger.child}>
                  <th scope="row" className="px-5 text-left font-medium md:px-7">
                    <Link to={indexPath(r.index_name)} className="hover:text-secondary">{label}</Link>
                  </th>
                  <td className="num px-3">{fmt(r.close)}</td>
                  <td className="num px-3"><ChangeChip value={r.change_pct} /></td>
                  <td className="spark hidden sm:table-cell"><Sparkline values={sparks.data?.[r.index_name.toUpperCase()] ?? []} label={`${label}, last six weeks`} /></td>
                  <td className="num hidden px-3 md:table-cell">{fmt(r.pe, 1)}</td>
                  <td className="num hidden px-5 md:table-cell md:px-7">{r.div_yield === null ? "–" : `${fmt(r.div_yield)}%`}</td>
                </motion.tr>
              );
            })}
            {!isLoading && rows.length === 0 && (
              <tr><td colSpan={6} className="px-5 py-6 text-muted-foreground md:px-7">The closing table is published after the market shuts at 15:30.</td></tr>
            )}
          </motion.tbody>
        </table>
      </div>
    </div>
  );
}
