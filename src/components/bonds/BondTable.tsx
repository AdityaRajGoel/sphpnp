import { Card } from "@/components/ui/card";
import { useStackTable } from "@/hooks/use-stack-table";
import { bondName, bondNote, bondYield, maturityYear, per100, rupees, timeLeft, type BondRow } from "@/lib/bonds";
import { plainNumber, signedPercent } from "@/lib/format-market";
import { istToday, shortDate } from "@/lib/market-data";
import type { BondKind } from "../../../supabase/functions/_shared/nse-bonds";

const cell = "px-3 py-2.5 text-right tabular-nums";
const tone = (v: number | null) => (v === null || v === 0 ? "" : v > 0 ? "text-gain" : "text-destructive");
const money = (v: number | null) => (v === null ? "—" : v.toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 }));

function Matures({ bond }: { bond: BondRow }) {
  const left = bond.matures_on ? timeLeft(bond.matures_on, istToday()) : null;
  return (
    <td className={cell}>
      {bond.matures_on ? shortDate(bond.matures_on) : maturityYear(bond) ?? "—"}
      {left && <span className="block text-xs text-muted-foreground">{left} left</span>}
    </td>
  );
}

/** Listed bonds of one kind. Company bonds get a price per ₹100 in place of a yield: NSE does not publish the interest dates a yield needs. */
export default function BondTable({ bonds, kind, caption }: { bonds: BondRow[]; kind: BondKind; caption: string }) {
  const ref = useStackTable();
  const company = kind === "company";
  const bill = kind === "treasury_bill";
  const heads = [...(bill ? [] : ["Coupon"]), "Matures", "Price (₹)", "Day", company ? "Per ₹100 owed" : "Yield", "Traded", "Last trade"];
  return (
    <Card className="overflow-x-auto p-0">
      <table ref={ref} className="stack-table w-full text-sm">
        <caption className="sr-only">{caption}</caption>
        <thead className="bg-muted/40 text-xs text-muted-foreground">
          <tr><th scope="col" className="px-4 py-2.5 text-left font-medium">Bond</th>{heads.map((h) => <th key={h} scope="col" className="px-3 py-2.5 text-right font-medium">{h}</th>)}</tr>
        </thead>
        <tbody>
          {bonds.map((b) => (
            <tr key={b.isin} className="border-t">
              <th scope="row" className="px-4 py-2.5 text-left font-medium">
                {bondName(b)}
                <span className="block text-xs text-muted-foreground">{[b.symbol, bondNote(b)].filter(Boolean).join(" · ")}</span>
              </th>
              {/* On a phone the name above already says the coupon. */}
              {!bill && <td className={`${cell} max-md:!hidden`}>{b.coupon === null ? "—" : b.coupon === 0 ? "None" : `${b.coupon.toFixed(2)}%`}</td>}
              <Matures bond={b} />
              <td className={`${cell} font-semibold`}>{money(b.price)}</td>
              <td className={`${cell} ${tone(b.change_pct)}`}>{signedPercent(b.change_pct)}</td>
              <td className={cell}>{company ? money(per100(b)) : plainNumber(bondYield(b), 2, "%")}</td>
              <td className={cell}>{rupees(b.value)}</td>
              <td className={cell}>{b.traded_on ? shortDate(b.traded_on) : "Not yet"}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </Card>
  );
}
