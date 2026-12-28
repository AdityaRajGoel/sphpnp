import { Link } from "react-router-dom";
import { Card } from "@/components/ui/card";
import { useStackTable } from "@/hooks/use-stack-table";
import { signedPercent } from "@/lib/format-market";
import { navText } from "@/lib/fund-page";
import type { NpsScheme } from "@/lib/nps";

export type SchemeRow = { key: string; name: string; note?: string; to?: string; own?: boolean; scheme: NpsScheme };

const cell = "px-3 py-2.5 text-right tabular-nums";
const tone = (v: number | null) => (v === null ? "text-muted-foreground" : v >= 0 ? "text-gain" : "text-destructive");

/** NPS schemes, or the plans of one, side by side: NAV and returns. */
export default function SchemeTable({ caption, first, rows }: { caption: string; first: string; rows: SchemeRow[] }) {
  const ref = useStackTable();
  return (
    <Card className="overflow-x-auto p-0">
      <table ref={ref} className="stack-table w-full text-sm">
        <caption className="sr-only">{caption}</caption>
        <thead className="bg-muted/40 text-xs text-muted-foreground">
          <tr><th scope="col" className="px-4 py-2.5 text-left font-medium">{first}</th>
            {["NAV", "1 year", "3 years p.a.", "5 years p.a."].map((h) => <th key={h} scope="col" className="px-3 py-2.5 text-right font-medium">{h}</th>)}</tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.key} className={`border-t ${r.own ? "bg-secondary/5" : "hover:bg-muted/30"}`}>
              <th scope="row" className="px-4 py-2.5 text-left font-medium">
                {r.to ? <Link to={r.to} className="underline-offset-2 hover:text-secondary hover:underline">{r.name}</Link> : r.name}
                {r.note && <span className="block text-xs font-normal text-muted-foreground">{r.note}</span>}
              </th>
              <td className={cell}>{navText(r.scheme.nav)}</td>
              {[r.scheme.ret_1y, r.scheme.ret_3y, r.scheme.ret_5y].map((v, i) => <td key={i} className={`${cell} ${tone(v)}`}>{signedPercent(v)}</td>)}
            </tr>
          ))}
        </tbody>
      </table>
    </Card>
  );
}
