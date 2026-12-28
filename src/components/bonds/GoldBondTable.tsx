import { Card } from "@/components/ui/card";
import { useStackTable } from "@/hooks/use-stack-table";
import { goldInterest, rupees, type GoldBondRow } from "@/lib/bonds";
import { plainNumber, signedPercent } from "@/lib/format-market";
import { shortDate } from "@/lib/market-data";

const cell = "px-3 py-2.5 text-right tabular-nums";
const tone = (v: number | null) => (v === null || v === 0 ? "" : v > 0 ? "text-gain" : "text-destructive");
const money = (v: number | null) => (v === null ? "—" : v.toLocaleString("en-IN", { maximumFractionDigits: 0 }));
const monthOf = (iso: string | null) => (iso ? new Date(`${iso}T00:00:00Z`).toLocaleDateString("en-IN", { month: "short", year: "numeric", timeZone: "UTC" }) : "—");
const HEADS = ["Matures", "Price a gram (₹)", "Day", "Issue price (₹)", "Since issue", "1 year", "Interest on price", "Traded", "Last trade"];

export default function GoldBondTable({ bonds, caption }: { bonds: GoldBondRow[]; caption: string }) {
  const ref = useStackTable();
  return (
    <Card className="overflow-x-auto p-0">
      <table ref={ref} className="stack-table w-full text-sm">
        <caption className="sr-only">{caption}</caption>
        <thead className="bg-muted/40 text-xs text-muted-foreground">
          <tr><th scope="col" className="px-4 py-2.5 text-left font-medium">Gold bond</th>{HEADS.map((h) => <th key={h} scope="col" className="px-3 py-2.5 text-right font-medium">{h}</th>)}</tr>
        </thead>
        <tbody>
          {bonds.map((b) => {
            const since = b.price !== null && b.issue_price ? (b.price / b.issue_price - 1) * 100 : null;
            return (
              <tr key={b.symbol} className="border-t">
                <th scope="row" className="px-4 py-2.5 text-left font-medium">{b.symbol}</th>
                <td className={cell}>{monthOf(b.matures_month)}</td>
                <td className={`${cell} font-semibold`}>{money(b.price)}</td>
                <td className={`${cell} ${tone(b.change_pct)}`}>{signedPercent(b.change_pct)}</td>
                <td className={cell}>{money(b.issue_price)}</td>
                <td className={`${cell} ${tone(since)}`}>{signedPercent(since, 1)}</td>
                <td className={`${cell} ${tone(b.change_1y_pct)}`}>{signedPercent(b.change_1y_pct, 1)}</td>
                <td className={cell}>{plainNumber(goldInterest(b), 2, "%")}</td>
                <td className={cell}>{rupees(b.value)}</td>
                <td className={cell}>{b.traded_on ? shortDate(b.traded_on) : "Not yet"}</td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </Card>
  );
}
