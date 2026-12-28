import { Link } from "react-router-dom";
import { Card } from "@/components/ui/card";
import { useStackTable } from "@/hooks/use-stack-table";
import { rupees } from "@/lib/bonds";
import { plainNumber, signedPercent } from "@/lib/format-market";
import { KIND_NAME, paidShare, priceChange, tradedValue, trustPath, type Trust } from "@/lib/trusts";

const cell = "px-3 py-2.5 text-right tabular-nums";
export const unitPrice = (v: number | null) => (v === null ? "—" : `₹${v.toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`);

/** Listed trusts side by side: the price, and the cash each unit was paid in the past year. */
export default function TrustTable({ caption, rows, own }: { caption: string; rows: Trust[]; own?: string }) {
  const ref = useStackTable();
  return (
    <Card className="overflow-x-auto p-0">
      <table ref={ref} className="stack-table w-full text-sm">
        <caption className="sr-only">{caption}</caption>
        <thead className="bg-muted/40 text-xs text-muted-foreground">
          <tr><th scope="col" className="px-4 py-2.5 text-left font-medium">Trust</th>
            {["Price", "Day", "Paid in the year", "Share of price", "1-year price", "Traded in the day"].map((h) => <th key={h} scope="col" className="px-3 py-2.5 text-right font-medium">{h}</th>)}</tr>
        </thead>
        <tbody>
          {rows.map((t) => (
            <tr key={t.symbol} className={`border-t ${t.symbol === own ? "bg-secondary/5" : "hover:bg-muted/30"}`}>
              <th scope="row" className="px-4 py-2.5 text-left font-medium">
                {t.symbol === own ? <span>{t.name}</span> : <Link to={trustPath(t.symbol)} className="underline-offset-2 hover:text-secondary hover:underline">{t.name}</Link>}
                <span className="block text-xs font-normal text-muted-foreground">{t.symbol} · {KIND_NAME[t.kind]}{t.symbol === own && " · this page"}</span>
              </th>
              <td className={cell}>{unitPrice(t.price)}</td>
              <td className={cell}>{signedPercent(t.change_pct)}</td>
              <td className={cell}>{t.paid_1y > 0 ? unitPrice(t.paid_1y) : "—"}</td>
              <td className={cell}>{plainNumber(paidShare(t), 2, "%") ?? "—"}</td>
              <td className={cell}>{signedPercent(priceChange(t))}</td>
              <td className={cell}>{rupees(tradedValue(t))}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </Card>
  );
}
