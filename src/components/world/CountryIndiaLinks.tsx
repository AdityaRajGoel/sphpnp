import type { ReactNode } from "react";
import { Link } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { Card } from "@/components/ui/card";
import SectionHeader from "@/components/ui/section-header";
import { linkHref, shortCompanyName } from "@/lib/company-links";
import { loadCountryOrders, loadHoldings, parentsIn, type Holding } from "@/lib/country-india-links";
import type { StoredEvent } from "@/lib/company-events";
import { filedDay } from "@/lib/filing-facts";
import { istDay } from "@/lib/ist";
import { companyName } from "@/lib/names";
import { shortRupees } from "@/lib/stock-disclosures";

const STALE_MS = 60 * 60_000;
const SHOWN = 25;
const link = "inline-flex min-h-11 items-center underline-offset-2 hover:text-secondary hover:underline md:min-h-0";
const source = "inline-flex min-h-11 items-center underline underline-offset-4 hover:text-secondary md:min-h-0";

function List({ title, note, children }: { title: string; note: string; children: ReactNode }) {
  return (
    <div className="mt-6">
      <h3 className="font-semibold">{title}</h3>
      <p className="mt-1 max-w-prose text-sm text-muted-foreground">{note}</p>
      <Card className="mt-3 p-0"><ul>{children}</ul></Card>
    </div>
  );
}

function Parents({ pairs, holdings }: { pairs: ReturnType<typeof parentsIn>; holdings: Map<string, Holding> | undefined }) {
  return (
    <List title="Parent listed here, Indian company listed in India" note="Each Indian company's own filing names the parent. The promoter holding counts all its promoters, so it can include more than the parent.">
      {pairs.map((p) => {
        const held = holdings?.get(p.symbol);
        return (
          <li key={p.symbol} className="border-b border-border px-4 py-3 text-sm last:border-0">
            <p className="flex flex-wrap gap-x-4">
              <Link to={p.href} translate="no" className={`${link} font-semibold`}>{p.filedAs}</Link>
              <Link to={linkHref("stock", p.symbol)} translate="no" className={`${link} font-semibold`}>{p.name}</Link>
            </p>
            <p className="min-h-5 text-muted-foreground">
              {held ? `Promoters held ${held.pct.toLocaleString("en-IN", { maximumFractionDigits: 2 })}% of the Indian company on ${filedDay(held.quarterEnd)}.` : holdings ? "We do not hold its promoter holding figure." : ""}
              {held?.filing && <>{" "}<a href={held.filing} target="_blank" rel="noopener noreferrer" className={source}>The holding filing</a></>}
            </p>
            <p className="text-xs text-muted-foreground">
              {`Parent named for the half-year to ${filedDay(p.periodEnd)}.`}{" "}
              <a href={p.filing} target="_blank" rel="noopener noreferrer" className={source}>The filing at NSE</a>
            </p>
          </li>
        );
      })}
    </List>
  );
}

function Orders({ orders, since }: { orders: StoredEvent[]; since: string | null }) {
  const shown = orders.slice(0, SHOWN);
  return (
    <List title="Orders from buyers here" note={`${since ? `From announcements by Indian listed companies since ${filedDay(since)}.` : "From announcements by Indian listed companies."} Each order is counted once. Newest first, ${shown.length} of ${orders.length}.`}>
      {shown.map((o) => (
        <li key={o.event_key} className="border-b border-border px-4 py-3 text-sm last:border-0">
          <p className="flex flex-wrap items-center justify-between gap-x-4">
            <Link to={linkHref("stock", o.symbol)} translate="no" className={`${link} font-semibold`}>{shortCompanyName(companyName(o.company ?? o.symbol))}</Link>
            <span className="tabular-nums">{o.amount === null ? "Value not given" : shortRupees(o.amount)}</span>
          </p>
          {o.party && <p>{"Buyer, as filed:"} <span translate="no">{companyName(o.party)}</span></p>}
          {o.title && <p className="break-words text-muted-foreground" translate="no">{o.title}</p>}
          <p className="text-xs text-muted-foreground">
            {`Filed ${filedDay(istDay(o.filed_at))}.`}{" "}
            <a href={o.source_url} target="_blank" rel="noopener noreferrer" className={source}>The notice at NSE</a>
          </p>
        </li>
      ))}
    </List>
  );
}

/** On a country's page: what ties it to Indian listed companies. Nothing is shown where we hold nothing. */
export default function CountryIndiaLinks({ slug }: { slug: string }) {
  const pairs = parentsIn(slug);
  const symbols = pairs.map((p) => p.symbol);
  const holdings = useQuery({ queryKey: ["parent-holdings", ...symbols], queryFn: () => loadHoldings(symbols), staleTime: STALE_MS, enabled: symbols.length > 0 });
  const found = useQuery({ queryKey: ["country-orders", slug], queryFn: () => loadCountryOrders(slug), staleTime: STALE_MS });
  const orders = found.data?.orders ?? [];
  if (pairs.length === 0 && orders.length === 0 && slug !== "us") return null;
  return (
    <section aria-labelledby="india-links" className="mt-12 scroll-mt-28">
      <SectionHeader compact id="india-links" title="Links with India" />
      {slug === "us" && (
        <p className="mt-2 text-sm">
          <Link to="/global-markets/indian-shares-abroad" className="link-arrow inline-flex min-h-11 items-center font-medium text-secondary">Indian shares that also trade in New York</Link>
        </p>
      )}
      {pairs.length > 0 && <Parents pairs={pairs} holdings={holdings.data} />}
      {orders.length > 0 && <Orders orders={orders} since={found.data!.since} />}
      {found.isError && <p className="mt-3 text-sm text-muted-foreground">Orders from buyers here could not be loaded just now.</p>}
    </section>
  );
}
