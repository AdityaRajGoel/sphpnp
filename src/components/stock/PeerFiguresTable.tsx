import { Card } from "@/components/ui/card";
import CompanyLink from "@/components/stock/CompanyLink";
import { AutoTerm } from "@/components/ui/term";
import type { PeerFigures } from "@/lib/business-peers";
import { shortCompanyName } from "@/lib/company-links";
import { signedPercent } from "@/lib/format-market";

const number = (v: number | null, digits = 0) => (v === null ? "—" : v.toLocaleString("en-IN", { minimumFractionDigits: digits, maximumFractionDigits: digits }));
const pct = (v: number | null) => (v === null ? "—" : signedPercent(v, 1));
/** How far today's close is under the year's high: a place in the range, not a merit, so never tinted. */
const belowHigh = (r: PeerFigures) => (r.high_52 ? pct((r.close / r.high_52 - 1) * 100) : "—");

/** Listed companies side by side: price, size, P/E and where each stands in its year. */
export default function PeerFiguresTable({ rows, self, caption }: { rows: PeerFigures[]; self?: string; caption: string }) {
  return (
    <Card tabIndex={0} className="overflow-x-auto p-0">
      <table className="data-table w-full min-w-[620px] text-sm">
        <caption className="sr-only">{caption}</caption>
        <thead>
          <tr className="border-b bg-muted/40">
            <th scope="col" className="sticky left-0 bg-muted p-3 text-left font-medium">Company</th>
            <th scope="col" className="whitespace-nowrap p-3 text-right font-medium">Price (₹)</th>
            <th scope="col" className="whitespace-nowrap p-3 text-right font-medium">Day</th>
            <th scope="col" className="whitespace-nowrap p-3 text-right font-medium"><AutoTerm>Market cap</AutoTerm> (₹ Cr)</th>
            <th scope="col" className="whitespace-nowrap p-3 text-right font-medium"><AutoTerm>P/E</AutoTerm></th>
            <th scope="col" className="whitespace-nowrap p-3 text-right font-medium">From 52-week high</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => {
            const isSelf = r.symbol === self;
            return (
              <tr key={r.symbol} aria-current={isSelf ? "true" : undefined} className={`border-b last:border-0 ${isSelf ? "bg-secondary/[0.07]" : "hover:bg-muted/30"}`}>
                <th scope="row" className={`sticky left-0 min-w-[9rem] max-w-[14rem] p-3 text-left ${isSelf ? "bg-[color-mix(in_srgb,hsl(var(--secondary))_7%,hsl(var(--card)))] font-semibold" : "bg-card font-normal"}`}>
                  <CompanyLink href={isSelf ? null : `/stock/${encodeURIComponent(r.symbol)}`}>{shortCompanyName(r.name)}</CompanyLink>
                </th>
                <td className="p-3 text-right tabular-nums">{number(r.close, 2)}</td>
                <td className="p-3 text-right tabular-nums">{pct(r.change_pct)}</td>
                <td className="p-3 text-right tabular-nums">{number(r.market_cap_cr)}</td>
                <td className="p-3 text-right tabular-nums">{r.pe !== null && r.pe > 0 ? number(r.pe, 1) : "—"}</td>
                <td className="p-3 text-right tabular-nums">{belowHigh(r)}</td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </Card>
  );
}
