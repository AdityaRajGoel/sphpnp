import { Link } from "react-router-dom";
import { Card } from "@/components/ui/card";
import { useStackTable } from "@/hooks/use-stack-table";
import { crore, dayName, dollars, gapText, millionDollars, monthName, rupees, type AbroadReport, type Comparison } from "@/lib/shares-abroad";

const HEADS = ["New York price", "Indian shares in one ADS", "New York, in rupees per share", "NSE close", "Difference", "Average day's trade, New York", "Average day's trade, NSE"];
const cell = "px-3 py-3 text-right align-top tabular-nums";
const link = "inline-flex min-h-11 items-center underline underline-offset-4 hover:text-secondary md:min-h-0";
const Note = ({ children }: { children: string }) => <span className="block text-xs text-muted-foreground">{children}</span>;

export function PriceTable({ rows }: { rows: Comparison[] }) {
  const ref = useStackTable();
  return (
    <Card className="overflow-x-auto p-0">
      <table ref={ref} className="stack-table w-full text-sm">
        <caption className="sr-only">Price in New York and on NSE</caption>
        <thead className="bg-muted/40 text-xs text-muted-foreground">
          <tr>
            <th scope="col" className="px-4 py-2.5 text-left font-medium">Company</th>
            {HEADS.map((h) => <th key={h} scope="col" className="px-3 py-2.5 text-right align-bottom font-medium">{h}</th>)}
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.share.us} className="border-t max-[479px]:![grid-template-columns:repeat(2,minmax(0,1fr))]">
              <th scope="row" className="px-4 py-3 text-left align-top font-medium">
                <span translate="no">{r.share.name}</span>
                <span className="flex flex-wrap gap-x-3 text-xs font-normal">
                  <Link to={`/stock/${r.share.nse}`} className={link}>NSE page</Link>
                  <Link to={r.href} className={link}>New York page</Link>
                </span>
              </th>
              <td className={cell}>{dollars(r.dollars)}<Note>{dayName(r.newYorkDate)}</Note></td>
              <td className={cell}>{r.share.sharesPerAds}<a href={r.share.url} target="_blank" rel="noopener noreferrer" aria-label={`${r.share.name}: Form 20-F at the SEC`} className="block text-xs underline underline-offset-4 hover:text-secondary max-md:flex max-md:min-h-11 max-md:items-center">{`Form 20-F, ${dayName(r.share.filed)}`}</a></td>
              <td className={cell}>{rupees(r.rupeesPerShare)}</td>
              <td className={cell}>{rupees(r.nseClose)}<Note>{dayName(r.nseDate)}</Note></td>
              <td className={`${cell} font-semibold`}>{gapText(r.gapPct)}</td>
              <td className={cell}>{r.newYorkAverage ? <>{millionDollars(r.newYorkAverage.dollars)}<Note>{crore(r.newYorkAverage.rupees)}</Note></> : <Note>Not held</Note>}</td>
              <td className={cell}>{r.nseAverage ? crore(r.nseAverage) : <Note>Not held</Note>}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </Card>
  );
}

export function MonthTable({ months }: { months: AbroadReport["months"] }) {
  const ref = useStackTable();
  const names = [...new Set(months.flatMap((m) => m.gaps.map((g) => g.month)))].sort().reverse();
  return (
    <Card className="overflow-x-auto p-0">
      <table ref={ref} className="stack-table w-full text-sm">
        <caption className="sr-only">Difference at each month's last close</caption>
        <thead className="bg-muted/40 text-xs text-muted-foreground">
          <tr>
            <th scope="col" className="px-4 py-2.5 text-left font-medium">Month</th>
            {months.map((m) => <th key={m.share.us} scope="col" translate="no" className="px-3 py-2.5 text-right font-medium">{m.share.name}</th>)}
          </tr>
        </thead>
        <tbody>
          {names.map((month) => (
            <tr key={month} className="border-t">
              <th scope="row" className="px-4 py-2 text-left font-medium">{monthName(month)}</th>
              {months.map((m) => {
                const gap = m.gaps.find((g) => g.month === month);
                return <td key={m.share.us} className="px-3 py-2 text-right tabular-nums">{gap ? gapText(gap.gapPct) : ""}</td>;
              })}
            </tr>
          ))}
        </tbody>
      </table>
    </Card>
  );
}
