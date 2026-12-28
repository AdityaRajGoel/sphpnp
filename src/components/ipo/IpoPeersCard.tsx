import { Link } from "react-router-dom";
import { Users } from "lucide-react";
import FactsTable, { type FactRow } from "@/components/world/FactsTable";
import type { Ipo } from "@/lib/ipo";
import { PROSPECTUS_NAME } from "@/lib/ipo-company";
import { shortDate } from "@/lib/market-data";
import type { PeerRow } from "../../../supabase/functions/_shared/prospectus-peers";

const CRORE = 1e7;
// The unit stays on one line with the word before it on a phone.
const COLUMNS: { label: string; of: (row: PeerRow) => number | null; digits: number }[] = [
  { label: "Revenue,\u00a0₹\u00a0crore", of: (r) => (r.revenue === null ? null : r.revenue / CRORE), digits: 0 },
  { label: "Earnings per share,\u00a0₹", of: (r) => r.eps, digits: 2 },
  { label: "P/E", of: (r) => r.pe, digits: 1 },
  { label: "Return on net worth,\u00a0%", of: (r) => r.ronw, digits: 1 },
  { label: "Book value per share,\u00a0₹", of: (r) => r.nav, digits: 2 },
];
const shown = (value: number | null, digits: number): string =>
  (value === null ? "—" : value.toLocaleString("en-IN", { minimumFractionDigits: digits, maximumFractionDigits: digits }).replace("-", "−"));

function nameOf(row: PeerRow, issuer: string) {
  if (row.own) return <span translate="no">{issuer}</span>;
  return row.symbol
    ? <Link to={`/stock/${encodeURIComponent(row.symbol)}`} translate="no" className="font-medium text-secondary underline-offset-2 hover:underline">{row.name}</Link>
    : <span translate="no">{row.name}</span>;
}

/** The listed companies the prospectus sets beside this one, with the figures it prints. Which of them is the better buy is not judged here. */
export default function IpoPeersCard({ ipo }: { ipo: Ipo }) {
  const facts = ipo.company_facts;
  const peers = facts?.peers?.rows ?? [];
  if (!facts || !peers.some((r) => !r.own)) return null;
  const columns = COLUMNS.filter((c) => peers.some((r) => c.of(r) !== null));
  const rows = [...peers].sort((a, b) => Number(b.own) - Number(a.own)).map((r): FactRow => ({
    key: r.name, name: nameOf(r, ipo.name), marked: r.own, cells: columns.map((c) => shown(c.of(r), c.digits)), values: columns.map((c) => c.of(r)),
  }));
  const left = facts.peers?.left ?? 0;
  return (
    <section aria-labelledby="ipo-peers-h" className="min-w-0">
      <div className="mb-4 flex items-start gap-2">
        <Users className="mt-0.5 size-5 shrink-0 text-secondary" aria-hidden="true" />
        <div>
          <h2 id="ipo-peers-h" className="text-h3">Listed companies it compares itself with</h2>
          <p className="mt-0.5 text-sm text-muted-foreground">Chosen by the company for its prospectus. Tap a heading to sort.</p>
        </div>
      </div>
      <FactsTable caption="Listed companies beside this one" head="Company" columns={columns.map((c) => c.label)} rows={rows} />
      <p className="mt-3 text-xs text-muted-foreground">
        <span>Figures as printed in the </span>
        <a href={facts.document_url} target="_blank" rel="noopener noreferrer" className="font-medium text-secondary underline underline-offset-2">{PROSPECTUS_NAME[facts.document_kind]}</a>
        {facts.document_date && <span>, {shortDate(facts.document_date)}</span>}<span>.</span>{" "}
        <span>P/E uses each share price from shortly before that date, so it has moved since. A dash means no figure is given.</span>{" "}
        {left > 0 && <span>{left === 1 ? "One more company is left out because its figures there do not fit together." : `${left} more companies are left out because their figures there do not fit together.`}</span>}
      </p>
    </section>
  );
}
