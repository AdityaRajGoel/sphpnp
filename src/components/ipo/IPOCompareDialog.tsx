import { Link } from "react-router-dom";
import { X } from "lucide-react";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { formatDate, formatGmpPercent, formatLotSize, formatMinInvestment, formatSubscription, gmpLabel, gmpPercent, gmpWithheld, signTone, type Ipo } from "@/lib/ipo";
import GmpNotice from "@/components/ipo/GmpNotice";
import { compareInfographic } from "@/lib/ipo-infographics";
import IPOSectionInfographic from "@/components/ipo/IPOSectionInfographic";

type Row = { label: string; render: (ipo: Ipo) => React.ReactNode };

const ROWS: Row[] = [
  { label: "Status", render: (ipo) => <Badge variant="outline" className="capitalize">{ipo.status}</Badge> },
  { label: "Board", render: (ipo) => (ipo.board === "sme" ? "SME" : "Mainboard") },
  { label: "Price band", render: (ipo) => ipo.price },
  { label: "Issue size", render: (ipo) => ipo.size },
  { label: "Lot size", render: (ipo) => formatLotSize(ipo.lot_size) },
  { label: "Min. investment", render: (ipo) => formatMinInvestment(ipo)?.amount ?? "Not yet published" },
  { label: "Fresh issue / OFS", render: (ipo) => (ipo.fresh_issue_crore === null && ipo.ofs_crore === null ? "—" : `₹${(ipo.fresh_issue_crore ?? 0).toLocaleString("en-IN")} / ₹${(ipo.ofs_crore ?? 0).toLocaleString("en-IN")} Cr`) },
  { label: "Promoter holding", render: (ipo) => (ipo.promoter_holding_pre === null ? "—" : `${ipo.promoter_holding_pre}% → ${ipo.promoter_holding_post ?? "—"}%`) },
  { label: "Subscribed", render: (ipo) => formatSubscription(ipo.subscription_total) ?? "—" },
  { label: "Opens", render: (ipo) => formatDate(ipo.open_date) },
  { label: "Closes", render: (ipo) => formatDate(ipo.close_date) },
  { label: "Listing date", render: (ipo) => formatDate(ipo.listing_date) },
  { label: "Listing gain", render: (ipo) => (ipo.listing_gain_pct === null ? "—" : <span className={signTone(ipo.listing_gain_pct)}>{`${ipo.listing_gain_pct >= 0 ? "+" : ""}${ipo.listing_gain_pct.toFixed(1)}%`}</span>) },
  // Listed issues only; "Not published" before listing (SEBI PR 75/2026).
  {
    label: "Last GMP",
    render: (ipo) => <span className={gmpWithheld(ipo) ? "text-muted-foreground" : `${signTone(ipo.gmp)} font-semibold`}>{gmpLabel(ipo)}{!gmpWithheld(ipo) && gmpPercent(ipo) !== null ? ` (${formatGmpPercent(gmpPercent(ipo))})` : ""}</span>,
  },
];

type Props = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  ipos: Ipo[];
  onRemove: (slug: string) => void;
};

export default function IPOCompareDialog({ open, onOpenChange, ipos, onRemove }: Props) {
  // Bars for the three measures where one issue really is more than another;
  // the table below still carries every field, these included.
  const chart = compareInfographic(ipos);
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-4xl">
        <DialogHeader>
          <DialogTitle>Comparing {ipos.length} IPOs</DialogTitle>
        </DialogHeader>
        <GmpNotice compact />
        {chart && <IPOSectionInfographic chart={chart} title={`Comparing ${ipos.length} IPOs`} />}
        <div className="overflow-x-auto -mx-6 px-6">
          <table className="w-full text-sm min-w-[520px]">
            <thead>
              <tr>
                <th className="text-left font-medium text-muted-foreground pb-3 pr-4 align-bottom">Field</th>
                {ipos.map((ipo) => (
                  <th key={ipo.id} className="text-left font-semibold pb-3 px-3 align-bottom min-w-[150px]">
                    <div className="flex items-start justify-between gap-2">
                      <Link to={`/ipo/${ipo.slug}`} className="hover:text-secondary transition-colors">{ipo.name}</Link>
                      <button onClick={() => onRemove(ipo.slug)} aria-label={`Remove ${ipo.name} from comparison`} className="text-muted-foreground hover:text-foreground shrink-0">
                        <X className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {ROWS.map((row) => (
                <tr key={row.label} className="border-t border-border">
                  <td className="py-2.5 pr-4 text-muted-foreground whitespace-nowrap">{row.label}</td>
                  {ipos.map((ipo) => <td key={ipo.id} className="py-2.5 px-3">{row.render(ipo)}</td>)}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {ipos.length < 2 && (
          <p className="text-sm text-muted-foreground">Select at least two IPOs from the list to compare them side by side.</p>
        )}
        <div className="flex justify-end">
          <Button variant="outline" onClick={() => onOpenChange(false)}>Close</Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
