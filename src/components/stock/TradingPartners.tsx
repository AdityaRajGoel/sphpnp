import { useState } from "react";
import { motion } from "motion/react";
import { Card } from "@/components/ui/card";
import SectionHeader from "@/components/ui/section-header";
import AnnualReportSource from "@/components/stock/AnnualReportSource";
import CompanyLink from "@/components/stock/CompanyLink";
import FilingSource from "@/components/stock/FilingSource";
import { largeCustomers, type AnnualFacts } from "@/lib/annual-report";
import { tradeShares, type ShareKey, type TradeShare } from "@/lib/company-business";
import { linkHref, shortCompanyName, type PageFinder } from "@/lib/company-links";
import { partiesOf, suppliersOf, type CompanyEvents, type OrderParty } from "@/lib/company-events";
import type { Filed } from "@/lib/filing-facts";
import { revealSection } from "@/lib/motion";
import { shortRupees } from "@/lib/stock-disclosures";
import type { Sustainability } from "../../../supabase/functions/_shared/filing-sustainability";

const NAMES_SHOWN = 6;
const PARAGRAPHS_SHOWN = 3;
const SHARE_LABELS: Record<ShareKey, string> = {
  dealers: "Sold through dealers and distributors", top_dealers: "Of that, through the ten largest dealers", sold_to_group: "Sold to its own group",
  india: "Bought from within India", small_producers: "Bought from small businesses", traders: "Bought through trading houses",
  bought_from_group: "Bought from its own group", payable_days: "Time taken to pay suppliers",
};
const COUNT_LABELS: Partial<Record<ShareKey, string>> = { dealers: "dealers", traders: "trading houses" };

function More({ count, all, onToggle }: { count: number; all: boolean; onToggle: () => void }) {
  return (
    <button type="button" aria-expanded={all} onClick={onToggle} className="mt-1 min-h-11 text-sm font-medium text-secondary underline-offset-2 hover:underline md:min-h-0">
      {all ? "Show fewer" : `Show all ${count}`}
    </button>
  );
}

function Shares({ items }: { items: TradeShare[] }) {
  if (items.length === 0) return null;
  return (
    <dl className="divide-y divide-border text-sm">
      {items.map((s) => (
        <div key={s.key} className="flex items-baseline justify-between gap-4 py-2 first:pt-0 last:pb-0">
          <dt className="min-w-0">
            {SHARE_LABELS[s.key]}
            {s.count !== null && COUNT_LABELS[s.key] && <span className="block text-xs tabular-nums text-muted-foreground">{s.count.toLocaleString("en-IN")} {COUNT_LABELS[s.key]}</span>}
          </dt>
          <dd className="shrink-0 text-right font-semibold tabular-nums">
            {s.value}
            {s.before !== null && <span className="block text-xs font-normal text-muted-foreground">{`${s.before} the year before`}</span>}
          </dd>
        </div>
      ))}
    </dl>
  );
}

function Parties({ title, note, parties, findPage }: { title: string; note: string; parties: OrderParty[]; findPage: PageFinder }) {
  const [all, setAll] = useState(false);
  if (parties.length === 0) return null;
  const shown = all ? parties : parties.slice(0, NAMES_SHOWN);
  return (
    <div className="border-t border-border pt-4 first:border-0 first:pt-0">
      <h3 className="text-sm font-semibold">{title}</h3>
      <p className="mt-0.5 text-xs text-muted-foreground">{note}</p>
      <ul className="mt-2 divide-y divide-border text-sm">
        {shown.map((p) => (
          <li key={p.symbol ?? p.name} className="flex items-baseline justify-between gap-4 py-2">
            <span className="min-w-0 break-words font-medium"><CompanyLink href={p.symbol ? linkHref("stock", p.symbol) : findPage(p.name)}>{shortCompanyName(p.name)}</CompanyLink></span>
            <span className="shrink-0 text-right tabular-nums">
              {p.amount !== null && <span className="block">{shortRupees(p.amount)}</span>}
              <span className="block text-xs text-muted-foreground">{p.orders === 1 ? "1 order" : `${p.orders} orders`}</span>
            </span>
          </li>
        ))}
      </ul>
      {parties.length > NAMES_SHOWN && <More count={parties.length} all={all} onToggle={() => setAll(!all)} />}
    </div>
  );
}

/** The company's own words on its customers, one paragraph a line. */
function InItsWords({ text }: { text: string }) {
  const [all, setAll] = useState(false);
  const lines = text.split("\n").filter(Boolean);
  const long = lines.length > PARAGRAPHS_SHOWN;
  return (
    <div className="border-t border-border pt-4 first:border-0 first:pt-0">
      <h3 className="text-sm font-semibold">In its own words</h3>
      <div className="mt-1.5 max-w-prose space-y-1.5 break-words text-sm text-muted-foreground">
        {(all ? lines : lines.slice(0, PARAGRAPHS_SHOWN)).map((line, i) => <p key={i}>{line}</p>)}
      </div>
      {long && (
        <button type="button" aria-expanded={all} onClick={() => setAll(!all)} className="mt-1 min-h-11 text-sm font-medium text-secondary underline-offset-2 hover:underline md:min-h-0">
          {all ? "Show less" : "Show the rest"}
        </button>
      )}
    </div>
  );
}

/** Whether any one customer brings a tenth of sales, with the sentence the company puts it in. */
export function LargeCustomerNote({ customers }: { customers: NonNullable<AnnualFacts["customers"]> }) {
  return (
    <div className="border-t border-border pt-4 text-sm first:border-0 first:pt-0">
      <p className="flex items-baseline justify-between gap-4"><span>Customers above 10% of sales</span> <span className="shrink-0 font-semibold tabular-nums">{largeCustomers(customers)}</span></p>
      {customers.said && <p className="mt-1 max-w-prose break-words text-xs text-muted-foreground">{customers.said}</p>}
    </div>
  );
}

type Props = { filing: Filed<Sustainability> | null; annual: AnnualFacts | null; events: CompanyEvents | null; findPage: PageFinder };

/** Who the company sells to and buys from: what it says itself, the customers its orders name, and who reports orders from it. */
export default function TradingPartners({ filing, annual, events, findPage }: Props) {
  const business = filing?.data.business;
  const { sells, buys } = tradeShares(business);
  const customers = partiesOf(events?.own ?? []);
  const suppliers = suppliersOf(events?.naming ?? []);
  const hasSells = sells.length > 0 || customers.length > 0 || Boolean(business?.customers) || Boolean(annual?.customers);
  const hasBuys = buys.length > 0 || suppliers.length > 0;
  if (!hasSells && !hasBuys) return null;
  return (
    <motion.section {...revealSection} aria-labelledby="partners-heading">
      <SectionHeader compact id="partners-heading" title="Customers and suppliers" className="mb-4"
        description="Who the company sells to and who it buys from, as far as its filings say." />
      <div className={hasSells && hasBuys ? "grid items-start gap-4 lg:grid-cols-2" : ""}>
        {hasSells && (
          <Card className="min-w-0 space-y-4 p-4 sm:p-5" role="group" aria-label="Customers">
            <h3 className="text-base font-semibold">Customers</h3>
            <Parties title="Named in its orders" note="Customers in the orders it has announced since mid-2025, by value." parties={customers} findPage={findPage} />
            {sells.length > 0 && <div className="border-t border-border pt-4"><Shares items={sells} /></div>}
            {annual?.customers && <LargeCustomerNote customers={annual.customers} />}
            {business?.customers && <InItsWords text={business.customers} />}
          </Card>
        )}
        {hasBuys && (
          <Card className="min-w-0 space-y-4 p-4 sm:p-5" role="group" aria-label="Suppliers">
            <h3 className="text-base font-semibold">Suppliers</h3>
            <Parties title="Listed companies with orders from it" note="Companies that told NSE this one had given them an order, by value." parties={suppliers} findPage={findPage} />
            {buys.length > 0 && <div className="border-t border-border pt-4"><Shares items={buys} /></div>}
          </Card>
        )}
      </div>
      {filing && business && (sells.length > 0 || buys.length > 0 || business.customers) && (
        <FilingSource filing={filing}>{`Shares are for FY${filing.period_end.slice(2, 4)}. Companies need not name their customers, so the list is not complete.`}</FilingSource>
      )}
      {annual?.customers && <AnnualReportSource report={annual}>Customers above 10% of sales.</AnnualReportSource>}
    </motion.section>
  );
}
