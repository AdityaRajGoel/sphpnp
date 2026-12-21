import { ExternalLink, FileText, Landmark } from "lucide-react";
import { Card, CardContent } from "@/components/ui/card";
import { GmpNote } from "@/components/ipo/GmpNotice";
import { formatDate, formatListingGain, formatLotSize, formatMinInvestment, formatRegistrar, formatRupees, isCollectionSource, isWebUrl, type Ipo } from "@/lib/ipo";
import { impliedListingPrice } from "@/lib/ipo-sections";
import { Term, AutoTerm } from "@/components/ui/term";

const Detail = ({ label, value }: { label: React.ReactNode; value: string }) => (
  <div className="flex items-start justify-between gap-4">
    <dt className="text-muted-foreground shrink-0"><AutoTerm context="ipo">{label}</AutoTerm></dt>
    <dd className="font-medium text-right min-w-0 break-words">
      {value}
    </dd>
  </div>
);

const crore = (value: number | null) => (value === null ? null : `₹${value.toLocaleString("en-IN")} Cr`);
const percent = (value: number | null) => (value === null ? null : `${value}%`);

/**
 * Everything the reconciled `ipos` row holds for one issue, with provenance
 * tags on every figure `field_sources` tracks. Every value is a real column
 * read straight off `ipo` — nothing here is inferred or invented, and every
 * absence renders as an explicit word rather than a blank or a zero.
 */
export default function IPOIssueDetailsCard({ ipo }: { ipo: Ipo }) {
  // The issue page's documents; the two URL columns stand in for rows read
  // before documents were collected.
  const documents = (ipo.documents && ipo.documents.length > 0
    ? ipo.documents
    : [
      ...(ipo.rhp_url ? [{ kind: "rhp" as const, label: "Red Herring Prospectus (RHP)", url: ipo.rhp_url }] : []),
      ...(ipo.drhp_url ? [{ kind: "drhp" as const, label: "Draft Red Herring Prospectus (DRHP)", url: ipo.drhp_url }] : []),
    ]).filter((doc) => isWebUrl(doc.url) && !isCollectionSource(doc.url));
  const min = formatMinInvestment(ipo);
  // Facts from the issue's own page. Each renders only when the page gave it,
  // so a row appears the moment sync-ipo-details has read the page.
  const pageFacts: [string, string | null][] = [
    ["Minimum investment", min ? `${min.amount}${min.basis ? ` (${min.basis})` : ""}` : null],
    ["Face value", ipo.face_value === null ? null : `₹${ipo.face_value} per share`],
    ["Issue type", ipo.issue_type],
    ["Sale type", ipo.sale_type],
    ["Fresh issue", crore(ipo.fresh_issue_crore)],
    ["Offer for sale", crore(ipo.ofs_crore)],
    ["Listing at", ipo.listing_exchanges],
    ["Refunds", ipo.refund_date ? formatDate(ipo.refund_date) : null],
    ["Shares credited", ipo.credit_date ? formatDate(ipo.credit_date) : null],
    ["Promoter holding", ipo.promoter_holding_pre !== null || ipo.promoter_holding_post !== null
      ? `${percent(ipo.promoter_holding_pre) ?? "—"} before · ${percent(ipo.promoter_holding_post) ?? "—"} after`
      : null],
    ["Lead managers", ipo.lead_managers && ipo.lead_managers.length > 0 ? ipo.lead_managers.join(", ") : null],
  ];

  return (
    <Card className="min-w-0">
      <CardContent className="p-4 md:p-5">
        <div className="flex items-center gap-2">
          <Landmark className="w-5 h-5 text-secondary" />
          <h2 className="text-h3">Issue details</h2>
        </div>

        <dl className="mt-5 space-y-3 text-sm">
          <Detail label="Board" value={ipo.board === "sme" ? "SME" : "Mainboard"} />
          <Detail label={<Term id="ipo-price-band">Price band</Term>} value={ipo.price} />
          <Detail label="Issue size" value={ipo.size} />
          <Detail label={<Term id="ipo-lot">Lot size</Term>} value={formatLotSize(ipo.lot_size)} />
          <Detail label="Opens" value={formatDate(ipo.open_date)} />
          <Detail label="Closes" value={formatDate(ipo.close_date)} />
          <Detail label="Allotment" value={formatDate(ipo.allotment_date)} />
          <Detail label="Listing" value={formatDate(ipo.listing_date)} />
          <div>
            <Detail label={<><Term id="gmp">GMP</Term>-implied listing price</>} value={formatRupees(impliedListingPrice(ipo))} />
            <GmpNote className="mt-1 block text-right" />
          </div>
          <Detail label="Listing price" value={ipo.listing_price !== null ? formatRupees(ipo.listing_price) : ipo.listing_day_close != null ? "Not published" : "Awaited"} />
          <Detail label="Listing gain" value={formatListingGain(ipo.listing_gain_pct) ?? (ipo.listing_day_close != null ? "Not published" : "Awaited")} />
          <Detail label="Registrar" value={formatRegistrar(ipo.registrar)} />
          {pageFacts.filter((fact): fact is [string, string] => fact[1] !== null).map(([label, value]) => (
            <Detail key={label} label={label} value={value} />
          ))}
        </dl>

        <div className="mt-5 pt-4 border-t border-border">
          <p className="text-xs font-semibold text-muted-foreground mb-2.5">Offer documents &amp; links</p>
          {documents.length > 0 ? (
            <div className="flex flex-col gap-2.5">
              {documents.map((doc) => <DocumentLink key={doc.kind} href={doc.url} label={doc.label} />)}
            </div>
          ) : (
            <p className="text-sm text-muted-foreground">Not disclosed by our sources yet.</p>
          )}
        </div>
      </CardContent>
    </Card>
  );
}

const DocumentLink = ({ href, label }: { href: string; label: string }) => (
  <a href={href} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1.5 text-sm font-semibold text-secondary hover:underline">
    <FileText className="w-4 h-4" />{label}<ExternalLink className="w-3 h-3" />
  </a>
);
