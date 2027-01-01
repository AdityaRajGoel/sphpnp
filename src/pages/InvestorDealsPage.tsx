import { useMemo, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { ArrowDown, ArrowUp, ArrowUpDown } from "lucide-react";
import { Bar, BarChart, CartesianGrid, Legend, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import Header from "@/components/Header";
import PageHeader from "@/components/PageHeader";
import Footer from "@/components/Footer";
import VisibleBreadcrumbs from "@/components/VisibleBreadcrumbs";
import SEOHead from "@/components/SEOHead";
import StockTicker from "@/components/StockTicker";
import WhatsAppButton from "@/components/WhatsAppButton";
import DownloadCsv, { type CsvColumn } from "@/components/DownloadCsv";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import StatTile from "@/components/ui/stat-tile";
import SectionHeader from "@/components/ui/section-header";
import { Term } from "@/components/ui/term";
import { CHART, EmptyState, axisTick, tooltipStyle } from "@/components/markets/chart-kit";
import { KIND_LABEL, dealValueCr } from "@/lib/deals";
import { croreText, fetchPartyDeals, partyDescription, partyTitle, perMonth, perStock, summariseParty, type PartyDeal } from "@/lib/deal-parties";
import { shortDate } from "@/lib/market-data";

const STALE_MS = 10 * 60_000;
const PAGE_ROWS = 100;
const plain = (v: number | null) => (v === null ? "—" : v.toLocaleString("en-IN"));
const rupees = (v: number | null) => (v === null ? "—" : `₹${v.toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`);
const signedCr = (v: number) => `${v > 0 ? "+" : v < 0 ? "−" : ""}${croreText(Math.abs(v))}`;
const tone = (v: number) => (v > 0.005 ? "text-secondary" : v < -0.005 ? "text-destructive" : "");
const monthLabel = (ym: string) => new Date(`${ym}-01T00:00:00Z`).toLocaleDateString("en-IN", { month: "short", year: "2-digit", timeZone: "UTC" });

const CSV_COLUMNS: CsvColumn<PartyDeal>[] = [
  { header: "Date", value: (d) => d.trade_date }, { header: "Symbol", value: (d) => d.symbol }, { header: "Company", value: (d) => d.company },
  { header: "Client name as filed", value: (d) => d.client }, { header: "Type", value: (d) => KIND_LABEL[d.kind] }, { header: "Side", value: (d) => d.side },
  { header: "Quantity", value: (d) => d.quantity }, { header: "Price (Rs)", value: (d) => d.price },
  { header: "Value (Rs crore)", value: (d) => { const v = dealValueCr(d); return v === null ? null : Number(v.toFixed(2)); } },
];

type SortKey = "date" | "symbol" | "kind" | "side" | "quantity" | "price" | "value";
const SORT_VALUE: Record<SortKey, (d: PartyDeal) => string | number> = {
  date: (d) => d.trade_date, symbol: (d) => d.symbol, kind: (d) => d.kind, side: (d) => d.side ?? "",
  quantity: (d) => d.quantity ?? 0, price: (d) => d.price ?? 0, value: (d) => dealValueCr(d) ?? 0,
};

function sortDeals(rows: PartyDeal[], key: SortKey, dir: "asc" | "desc"): PartyDeal[] {
  const sign = dir === "asc" ? 1 : -1;
  const get = SORT_VALUE[key];
  return [...rows].sort((a, b) => {
    const x = get(a); const y = get(b);
    return sign * (typeof x === "number" ? x - (y as number) : x.localeCompare(y as string)) || b.trade_date.localeCompare(a.trade_date) || a.deal_key.localeCompare(b.deal_key);
  });
}

function SortTh({ label, k, sort, onSort, num }: { label: string; k: SortKey; sort: { key: SortKey; dir: "asc" | "desc" }; onSort: (k: SortKey) => void; num?: boolean }) {
  const active = sort.key === k;
  const Icon = !active ? ArrowUpDown : sort.dir === "asc" ? ArrowUp : ArrowDown;
  return (
    <th scope="col" aria-sort={active ? (sort.dir === "asc" ? "ascending" : "descending") : undefined} className={`whitespace-nowrap px-3 ${num ? "num" : "text-left"}`}>
      <button type="button" onClick={() => onSort(k)} className="inline-flex min-h-11 items-center gap-1 font-medium hover:text-foreground md:min-h-0">
        {label}<Icon className="h-3 w-3 shrink-0" aria-hidden="true" />
      </button>
    </th>
  );
}

const StockLink = ({ symbol, company }: { symbol: string; company: string | null }) => (
  <Link to={`/stock/${encodeURIComponent(symbol)}`} title={company ?? undefined} className="font-semibold hover:text-secondary hover:underline underline-offset-2">{symbol}</Link>
);

function MonthlyChart({ deals }: { deals: PartyDeal[] }) {
  const data = useMemo(() => perMonth(deals).map((m) => ({ month: monthLabel(m.month), Bought: Number(m.boughtCr.toFixed(2)), Sold: Number(m.soldCr.toFixed(2)) })), [deals]);
  return (
    <div className="h-64 w-full" role="img" aria-label={`Value bought and sold each month, in rupees crore, over ${data.length} months`}>
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={data} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
          <CartesianGrid stroke={CHART.grid} vertical={false} />
          <XAxis dataKey="month" tick={axisTick} tickLine={false} axisLine={false} />
          <YAxis tick={axisTick} tickLine={false} axisLine={false} width={56} tickFormatter={(v: number) => v.toLocaleString("en-IN")} />
          <Tooltip {...tooltipStyle} formatter={(v: number) => [`₹${croreText(v)} crore`]} />
          <Legend iconType="square" wrapperStyle={{ fontSize: 12 }} />
          <Bar dataKey="Bought" fill={CHART.up} radius={[3, 3, 0, 0]} />
          <Bar dataKey="Sold" fill={CHART.down} radius={[3, 3, 0, 0]} />
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}

function Shell({ name, noindex, ready, children }: { name: string; noindex?: boolean; ready: boolean; children: React.ReactNode }) {
  const crumbs = [{ name: "Home", url: "/" }, { name: "Bulk & Block Deals", url: "/bulk-block-deals" }, { name: "Investors", url: "/bulk-block-deals/investors" }, { name: name }];
  return (
    <div className="min-h-svh bg-background">
      <SEOHead title={partyTitle(name)} description={partyDescription(name)} breadcrumbs={crumbs} noindex={noindex}
        jsonLd={{ "@type": "WebPage", name: `${name}: bulk and block deals`, isAccessibleForFree: true }} />
      <Header />
      <StockTicker />
      <VisibleBreadcrumbs items={crumbs} />
      <main className="container mx-auto px-4 py-8 max-sm:pt-4" data-list-state={ready ? "ready" : "loading"}>{children}</main>
      <Footer />
      <WhatsAppButton />
    </div>
  );
}

/** /bulk-block-deals/investor/:slug: every bulk and block deal NSE and BSE disclosed for one client, name spellings grouped. */
export default function InvestorDealsPage() {
  const { slug = "" } = useParams();
  const q = useQuery({ queryKey: ["party-deals", slug], queryFn: () => fetchPartyDeals(slug), staleTime: STALE_MS });
  const deals = useMemo(() => q.data ?? [], [q.data]);
  const summary = useMemo(() => summariseParty(deals), [deals]);
  const stocks = useMemo(() => perStock(deals), [deals]);
  const [sort, setSort] = useState<{ key: SortKey; dir: "asc" | "desc" }>({ key: "date", dir: "desc" });
  const [shown, setShown] = useState(PAGE_ROWS);
  const sorted = useMemo(() => sortDeals(deals, sort.key, sort.dir), [deals, sort]);
  const onSort = (key: SortKey) => setSort((s) => (s.key === key ? { key, dir: s.dir === "asc" ? "desc" : "asc" } : { key, dir: key === "symbol" || key === "kind" || key === "side" ? "asc" : "desc" }));

  const name = summary.variants[0] ?? slug.replace(/-/g, " ").toUpperCase();

  if (q.isPending) return <Shell name={name} noindex ready={false}><Skeleton className="h-96 w-full" /></Shell>;
  if (q.isError) {
    return <Shell name={name} noindex ready><Card className="p-6 text-center text-sm text-muted-foreground">The deals could not be loaded right now.<Button variant="outline" size="sm" className="ml-3 h-11 md:h-9" onClick={() => q.refetch()}>Try again</Button></Card></Shell>;
  }
  if (deals.length === 0) {
    return <Shell name={name} noindex ready><EmptyState text="No bulk or block deals found for this name." /><p className="mt-4 text-center text-sm"><Link to="/bulk-block-deals/investors" className="underline underline-offset-4 hover:text-secondary">Browse all investors</Link></p></Shell>;
  }

  return (
    <Shell name={name} ready>
      <PageHeader eyebrow="Investor" title={name} description={`${summary.deals.toLocaleString("en-IN")} bulk and block deals in ${summary.stocks.toLocaleString("en-IN")} stock${summary.stocks === 1 ? "" : "s"}, from ${shortDate(summary.firstDate)} to ${shortDate(summary.lastDate)}.`} />
      <p className="max-w-3xl text-[0.9375rem] leading-relaxed text-muted-foreground">
        A <Term id="bulk-deal">bulk deal</Term> is a trade of more than 0.5% of a company&apos;s shares in one day; a <Term id="block-deal">block deal</Term> is
        one large negotiated trade. Both are disclosed with the client&apos;s name after the close. Source: NSE and BSE daily deal disclosures, latest data {shortDate(summary.lastDate)}.
        It shows what one client did, not what you should do.
      </p>

      <div className="mt-6 grid grid-cols-2 gap-3 lg:grid-cols-5">
        <StatTile label="Deals" value={summary.deals.toLocaleString("en-IN")} />
        <StatTile label="Stocks traded" value={summary.stocks.toLocaleString("en-IN")} />
        <StatTile label="Total bought" value={`₹${croreText(summary.boughtCr)} cr`} />
        <StatTile label="Total sold" value={`₹${croreText(summary.soldCr)} cr`} />
        <StatTile label="Net" value={<span className={tone(summary.netCr)}>{signedCr(summary.netCr)} cr</span>} />
      </div>

      <section aria-labelledby="monthly" className="mt-10">
        <SectionHeader compact as="h2" id="monthly" title="Value traded by month" description="Bought and sold, in ₹ crore (quantity times price)." />
        <Card className="mt-3 p-4"><MonthlyChart deals={deals} /></Card>
      </section>

      <section aria-labelledby="by-stock" className="mt-10">
        <SectionHeader compact as="h2" id="by-stock" title="Stock by stock" description="Values in ₹ crore. Net is bought less sold." />
        <Card className="mt-3 max-h-[32rem] overflow-auto p-0">
          <table className="data-table w-full min-w-[56rem] text-sm tabular-nums">
            <caption className="sr-only">Deals by stock for {name}</caption>
            <thead><tr>
              <th scope="col" className="px-3 text-left">Stock</th><th scope="col" className="num">Deals</th>
              <th scope="col" className="num">Bought qty</th><th scope="col" className="num">Bought value</th>
              <th scope="col" className="num">Sold qty</th><th scope="col" className="num">Sold value</th>
              <th scope="col" className="num">Net</th><th scope="col" className="px-3 text-left">First</th><th scope="col" className="px-3 text-left">Last</th>
            </tr></thead>
            <tbody>
              {stocks.map((s) => (
                <tr key={s.symbol}>
                  <th scope="row" className="px-3 text-left font-normal"><StockLink symbol={s.symbol} company={s.company} /></th>
                  <td className="num">{s.deals}</td>
                  <td className="num">{plain(s.boughtQty)}</td><td className="num">{croreText(s.boughtCr)}</td>
                  <td className="num">{plain(s.soldQty)}</td><td className="num">{croreText(s.soldCr)}</td>
                  <td className={`num ${tone(s.netCr)}`}>{signedCr(s.netCr)}</td>
                  <td className="whitespace-nowrap px-3 text-muted-foreground">{shortDate(s.firstDate)}</td>
                  <td className="whitespace-nowrap px-3 text-muted-foreground">{shortDate(s.lastDate)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </Card>
      </section>

      <section aria-labelledby="all-deals" className="mt-10">
        <SectionHeader compact as="h2" id="all-deals" title="All deals" description={`Showing ${Math.min(shown, sorted.length).toLocaleString("en-IN")} of ${sorted.length.toLocaleString("en-IN")}. Column headers sort the table.`}
          action={<DownloadCsv rows={sorted} columns={CSV_COLUMNS} filename={`deals-${slug}`.slice(0, 80)} />} />
        <Card className="mt-3 max-h-[70vh] overflow-auto p-0">
          <table className="data-table w-full min-w-[48rem] text-sm tabular-nums">
            <caption className="sr-only">Every bulk and block deal for {name}</caption>
            <thead><tr>
              <SortTh label="Date" k="date" sort={sort} onSort={onSort} /><SortTh label="Stock" k="symbol" sort={sort} onSort={onSort} />
              <SortTh label="Type" k="kind" sort={sort} onSort={onSort} /><SortTh label="Side" k="side" sort={sort} onSort={onSort} />
              <SortTh label="Quantity" k="quantity" sort={sort} onSort={onSort} num /><SortTh label="Avg price" k="price" sort={sort} onSort={onSort} num />
              <SortTh label="Value (₹ cr)" k="value" sort={sort} onSort={onSort} num />
            </tr></thead>
            <tbody>
              {sorted.slice(0, shown).map((d) => {
                const v = dealValueCr(d);
                return (
                  <tr key={d.deal_key}>
                    <td className="whitespace-nowrap px-3 text-muted-foreground">{shortDate(d.trade_date)}</td>
                    <td className="px-3"><StockLink symbol={d.symbol} company={d.company} /></td>
                    <td className="px-3 text-muted-foreground">{KIND_LABEL[d.kind]}</td>
                    <td className="px-3">{d.side === "buy" ? "Buy" : d.side === "sell" ? "Sell" : "—"}</td>
                    <td className="num">{plain(d.quantity)}</td><td className="num">{rupees(d.price)}</td>
                    <td className="num font-medium">{v === null ? "—" : croreText(v)}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </Card>
        {shown < sorted.length && (
          <div className="mt-3 flex justify-center"><Button variant="outline" className="h-11" onClick={() => setShown((n) => n + PAGE_ROWS)}>Show {Math.min(PAGE_ROWS, sorted.length - shown)} more</Button></div>
        )}
      </section>

      {summary.variants.length > 1 && (
        <section aria-labelledby="variants" className="mt-10">
          <SectionHeader compact as="h2" id="variants" title="Names grouped here" description="The exchanges spell one client in several ways. These filings were counted together." />
          <ul className="mt-3 flex flex-wrap gap-2 text-sm">
            {summary.variants.map((v) => <li key={v} className="rounded-md border bg-card px-3 py-1.5">{v}</li>)}
          </ul>
        </section>
      )}

      <p className="mt-10 text-xs text-muted-foreground">
        From NSE and BSE bulk and block deal disclosures, stored as published; value is quantity times the reported price, a block deal that is also in the bulk list counts once, and names are grouped by spelling only, so two different firms with a similar name are not merged unless they are spelled alike.
        Information only, not investment advice or a recommendation to buy or sell any security.
        See <Link to="/bulk-block-deals" className="underline underline-offset-4 hover:text-secondary">all bulk and block deals</Link> or the <Link to="/bulk-block-deals/investors" className="underline underline-offset-4 hover:text-secondary">list of investors</Link>.
      </p>
    </Shell>
  );
}
