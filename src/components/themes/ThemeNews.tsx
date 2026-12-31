import { useState } from "react";
import CompanyLink from "@/components/stock/CompanyLink";
import EventRow from "@/components/stock/EventRow";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import SectionHeader from "@/components/ui/section-header";
import { partiesOf, type StoredEvent, type YearlySales } from "@/lib/company-events";
import { linkHref, shortCompanyName } from "@/lib/company-links";
import { shortRupees } from "@/lib/stock-disclosures";

const FIRST = 6;
const BUYERS = 6;

/** Every row is in the page, so that a printed copy has them all; the screen shows the first few until asked. */
function EventList({ events, sales }: { events: readonly StoredEvent[]; sales: Map<string, YearlySales> }) {
  const [all, setAll] = useState(false);
  return (
    <Card className="p-5">
      <ul className="divide-y">{events.map((e, i) => <EventRow key={e.event_key} event={e} showCompany sales={sales.get(e.symbol)} className={all || i < FIRST ? undefined : "hidden print:grid"} />)}</ul>
      {!all && events.length > FIRST && <Button variant="outline" size="sm" className="mt-4 print:hidden" onClick={() => setAll(true)}>Show all {events.length}</Button>}
    </Card>
  );
}

/** What listed companies announced in the field: who is ordering, the orders, then plants and deals. */
export default function ThemeNews({ orders, other, sales, span }: { orders: readonly StoredEvent[]; other: readonly StoredEvent[]; sales: Map<string, YearlySales>; span: string }) {
  const buyers = partiesOf(orders).slice(0, BUYERS);
  if (orders.length === 0 && other.length === 0) return null;
  return (
    <>
      {orders.length > 0 && (
        <section aria-labelledby="orders" className="mt-12">
          <SectionHeader compact id="orders" title="Orders won" description={`Contracts in this field that companies listed on NSE have announced${span}.`} />
          <div className="mt-4 grid gap-4 lg:grid-cols-3">
            <div className="lg:col-span-2"><EventList events={orders} sales={sales} /></div>
            {buyers.length > 0 && (
              <Card className="h-fit p-5">
                <h3 className="font-semibold">Who placed them</h3>
                <p className="mt-0.5 text-xs text-muted-foreground">Customers named in the notices, by value</p>
                <ol className="mt-3 divide-y text-sm">
                  {buyers.map((b) => (
                    <li key={b.name} className="flex items-baseline justify-between gap-4 py-2">
                      <span className="min-w-0 break-words"><CompanyLink href={b.symbol ? linkHref("stock", b.symbol) : null}>{shortCompanyName(b.name)}</CompanyLink> <span className="text-xs text-muted-foreground">{b.orders} {b.orders === 1 ? "order" : "orders"}</span></span>
                      <span className="shrink-0 tabular-nums">{b.amount === null ? "No value given" : shortRupees(b.amount)}</span>
                    </li>
                  ))}
                </ol>
              </Card>
            )}
          </div>
        </section>
      )}
      {other.length > 0 && (
        <section aria-labelledby="plans" className="mt-12">
          <SectionHeader compact id="plans" title="Plants, deals and agreements" description={`Other notices in this field${span}.`} />
          <div className="mt-4"><EventList events={other} sales={sales} /></div>
        </section>
      )}
    </>
  );
}
