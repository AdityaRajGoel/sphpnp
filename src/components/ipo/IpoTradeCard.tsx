import { Link } from "react-router-dom";
import { Handshake } from "lucide-react";
import FactsTable, { type FactRow } from "@/components/world/FactsTable";
import ProspectusSource from "@/components/ipo/ProspectusSource";
import type { Ipo } from "@/lib/ipo";
import type { Period } from "../../../supabase/functions/_shared/prospectus-periods";
import type { NamedShare, TradeShares } from "../../../supabase/functions/_shared/prospectus-trade";

/** As many years as fit across a phone. */
const PERIODS_SHOWN = 3;
const NO_FIGURE = "—";
const SIDES = {
  customers: { title: "Largest customers", head: "Share of sales", one: "Largest customer", many: "customers", named: "Customers it names" },
  suppliers: { title: "Largest suppliers", head: "Share of purchases", one: "Largest supplier", many: "suppliers", named: "Suppliers it names" },
} as const;
type Side = keyof typeof SIDES;

const monthOf = (iso: string): string => new Date(`${iso}T00:00:00Z`).toLocaleDateString("en-IN", { month: "short", year: "numeric", timeZone: "UTC" });
const columnOf = ({ end, months }: Period): string => (months === 12 ? `Year to ${monthOf(end)}` : `${months} months to ${monthOf(end)}`);
const shown = (share: number | null): string => (share === null ? NO_FIGURE : `${share.toLocaleString("en-IN", { minimumFractionDigits: 1, maximumFractionDigits: 1 })}%`);

function nameOf({ name, symbol }: NamedShare) {
  return symbol
    ? <Link to={`/stock/${encodeURIComponent(symbol)}`} translate="no" className="font-medium text-secondary underline-offset-2 hover:underline">{name}</Link>
    : <span translate="no">{name}</span>;
}

const toRow = (key: string, name: FactRow["name"], shares: (number | null)[]): FactRow => ({ key, name, cells: shares.slice(0, PERIODS_SHOWN).map(shown), share: shares[0] ?? undefined });
const topRows = (side: Side, { top }: TradeShares): FactRow[] => top.map((t) => toRow(String(t.count), t.count === 1 ? SIDES[side].one : `Largest ${t.count} ${SIDES[side].many}`, t.shares));
/** The companies named for a period on the page. */
const namedRows = ({ named }: TradeShares): FactRow[] => named.filter((n) => n.shares.slice(0, PERIODS_SHOWN).some((s) => s !== null)).map((n) => toRow(n.name, nameOf(n), n.shares));

function SideTables({ side, trade }: { side: Side; trade: TradeShares }) {
  const words = SIDES[side], columns = trade.periods.slice(0, PERIODS_SHOWN).map(columnOf);
  const top = topRows(side, trade), named = namedRows(trade);
  return (
    <div className="grid min-w-0 content-start gap-4">
      {top.length > 0 && <div className="min-w-0"><FactsTable caption={words.title} captionShown head={words.head} columns={columns} rows={top} /></div>}
      {named.length > 0 && <div className="min-w-0"><FactsTable caption={words.named} captionShown head={words.head} columns={columns} rows={named} limit={5} /></div>}
    </div>
  );
}

/** How much of its sales and purchases the company has with its largest customers and suppliers, as its prospectus prints it. */
export default function IpoTradeCard({ ipo }: { ipo: Ipo }) {
  const facts = ipo.company_facts, trade = facts?.trade;
  const sides = (["customers", "suppliers"] as const).flatMap((side) => { const shares = trade?.[side]; return shares ? [{ side, shares }] : []; });
  if (!facts || sides.length === 0) return null;
  const named = sides.flatMap(({ shares }) => namedRows(shares)), rows = [...named, ...sides.flatMap(({ side, shares }) => topRows(side, shares))];
  return (
    <section aria-labelledby="ipo-trade-h" className="min-w-0">
      <div className="mb-4 flex items-start gap-2">
        <Handshake className="mt-0.5 size-5 shrink-0 text-secondary" aria-hidden="true" />
        <div>
          <h2 id="ipo-trade-h" className="text-h3">Who it sells to and buys from</h2>
          <p className="mt-0.5 text-sm text-muted-foreground">How much of its business is with its largest customers and suppliers.</p>
        </div>
      </div>
      <div className={`grid gap-5 ${sides.length > 1 ? "lg:grid-cols-2" : "max-w-3xl"}`}>
        {sides.map(({ side, shares }) => <SideTables key={side} side={side} trade={shares} />)}
      </div>
      <p className="mt-3 text-xs text-muted-foreground"><ProspectusSource facts={facts} />{named.length > 0 && <>{" "}<span>Only companies are named here, not partnerships or people.</span></>}{rows.some((r) => r.cells.includes(NO_FIGURE)) && <>{" "}<span>A dash means no figure is given.</span></>}</p>
    </section>
  );
}
