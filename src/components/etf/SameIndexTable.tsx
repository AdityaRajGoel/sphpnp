import { useState } from "react";
import { Link } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { useStackTable } from "@/hooks/use-stack-table";
import { rupees } from "@/lib/bonds";
import { etfName, etfPath, paysOut, usablePremium, type EtfOverview } from "@/lib/etf-page";
import { signedPercent } from "@/lib/format-market";

const FIRST = 8;
const cell = "px-3 py-2.5 text-right tabular-nums";
const tone = (v: number | null) => (v === null ? "text-muted-foreground" : v >= 0 ? "text-gain" : "text-destructive");

/** Every ETF on one index: the same thing bought through different funds, so cost, tracking and trading are what differ. */
export default function SameIndexTable({ rows, own }: { rows: EtfOverview[]; own: EtfOverview }) {
  const ref = useStackTable();
  const [all, setAll] = useState(false);
  // The fund whose page this is stays in the list wherever it falls.
  const shown = all ? rows : rows.filter((e, i) => i < FIRST || e.symbol === own.symbol);
  return (
    <>
    <Card className="overflow-x-auto p-0">
      <table ref={ref} className="stack-table w-full text-sm">
        <caption className="sr-only">{own.tracks} ETFs on NSE</caption>
        <thead className="bg-muted/40 text-xs text-muted-foreground">
          <tr><th scope="col" className="px-4 py-2.5 text-left font-medium">Fund</th>
            {["1 year", "3 years p.a.", "5 years p.a.", "Against NAV", "Traded in the day"].map((h) => <th key={h} scope="col" className="px-3 py-2.5 text-right font-medium">{h}</th>)}</tr>
        </thead>
        <tbody>
          {shown.map((e) => {
            const returns = paysOut(e) ? [null, null, null] : [e.ret_1y, e.ret_3y, e.ret_5y];
            return (
              <tr key={e.symbol} className={`border-t ${e.symbol === own.symbol ? "bg-secondary/5" : "hover:bg-muted/30"}`}>
                <th scope="row" className="px-4 py-2.5 text-left font-medium">
                  {e.symbol === own.symbol ? <span>{etfName(e)}</span> : <Link to={etfPath(e.symbol)} className="underline-offset-2 hover:text-secondary hover:underline">{etfName(e)}</Link>}
                  <span className="block text-xs font-normal text-muted-foreground">{e.symbol}{e.symbol === own.symbol && " · this page"}</span>
                </th>
                {returns.map((v, i) => <td key={i} className={`${cell} ${tone(v)}`}>{signedPercent(v)}</td>)}
                <td className={cell}>{signedPercent(usablePremium(e.premium_pct, e.nav))}</td>
                <td className={cell}>{rupees(e.value)}</td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </Card>
    {rows.length > shown.length && <Button variant="outline" className="mt-3" onClick={() => setAll(true)}>Show all {rows.length}</Button>}
    </>
  );
}
