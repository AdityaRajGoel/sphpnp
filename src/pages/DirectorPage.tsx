import { useMemo } from "react";
import { Link, useParams } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import DataPageShell from "@/components/DataPageShell";
import { SectionHeading } from "@/components/markets/chart-kit";
import CompanyLink from "@/components/stock/CompanyLink";
import WordList from "@/components/stock/WordList";
import { Card } from "@/components/ui/card";
import { LoadingNotice } from "@/components/ui/loading-notice";
import { Skeleton } from "@/components/ui/skeleton";
import { useStackTable } from "@/hooks/use-stack-table";
import { linkHref, shortCompanyName } from "@/lib/company-links";
import { directorDescription, directorPath, directorTitle, isIndexed, loadDirector, loadMarketValues, loadOwnTrades, committeeName, type DirectorPage as Director, type OwnTrade } from "@/lib/directors";
import { filedDay, filedMonth } from "@/lib/filing-facts";
import { shortRupees, webHref } from "@/lib/stock-disclosures";
import NotFound from "@/pages/NotFound";

const STALE_MS = 60 * 60_000;
const CRORE = 1e7;
const TRADES_SHOWN = 20;
const TRAIL = [{ name: "Directors", url: "/directors" }];
const TRADE_LABELS: Record<OwnTrade["transaction"], string> = { buy: "Bought", sell: "Sold", pledge: "Pledged", revoke: "Pledge released", other: "Other" };
const FAQ = [
  { q: "What is an independent director?", a: "A board member with no business or family tie to the company or its promoters, there to look after all shareholders. At least a third of a listed company's board must be independent, and half when the chairperson is an executive or a promoter." },
  { q: "What do the committees do?", a: "The audit committee checks the accounts and the auditors. Nomination and remuneration picks directors and sets pay. Stakeholders relationship handles investors' complaints. Risk management watches what could go wrong." },
  { q: "How current is this?", a: "Companies file a governance report every quarter, so a director who joined or left since the last one may be missing or still shown. The month of each report is under the table." },
];

function Boards({ director }: { director: Director }) {
  const ref = useStackTable();
  const symbols = director.seats.map((s) => s.symbol);
  const values = useQuery({ queryKey: ["market-values", symbols], queryFn: () => loadMarketValues(symbols), staleTime: STALE_MS });
  // Largest company first; those without a value keep their place at the end.
  const seats = useMemo(() => [...director.seats].sort((a, b) => (values.data?.get(b.symbol) ?? -1) - (values.data?.get(a.symbol) ?? -1) || a.company.localeCompare(b.company)), [director.seats, values.data]);
  return (
    <Card className="overflow-x-auto p-0">
      <table ref={ref} className="stack-table w-full text-sm">
        <caption className="sr-only">Listed boards {director.name} sits on</caption>
        <thead className="bg-muted/40 text-xs text-muted-foreground">
          <tr>
            <th scope="col" className="px-4 py-2.5 text-left font-medium">Company</th>
            <th scope="col" className="px-3 py-2.5 text-left font-medium">Role</th>
            <th scope="col" className="px-3 py-2.5 text-left font-medium">On the board since</th>
            <th scope="col" className="px-3 py-2.5 text-left font-medium">Committees</th>
            <th scope="col" className="px-4 py-2.5 text-right font-medium">Market value</th>
          </tr>
        </thead>
        <tbody>
          {seats.map((s) => (
            <tr key={s.symbol} className="border-t align-top hover:bg-muted/30">
              <th scope="row" className="px-4 py-2.5 text-left font-medium">
                <CompanyLink href={linkHref("stock", s.symbol)}>{shortCompanyName(s.company)}</CompanyLink>
                <span className="block text-xs font-normal text-muted-foreground">{s.symbol}</span>
              </th>
              <td className="px-3 py-2.5"><WordList words={[...s.roles, s.category]} /></td>
              <td className="whitespace-nowrap px-3 py-2.5 tabular-nums">{s.since ? filedMonth(s.since) : "—"}</td>
              <td className="stack-wide px-3 py-2.5"><WordList words={s.committees.map((c) => committeeName(c))} /></td>
              <td className="px-4 py-2.5 text-right tabular-nums">{values.data?.has(s.symbol) ? shortRupees(values.data.get(s.symbol)! * CRORE) : "—"}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </Card>
  );
}

function Trades({ director }: { director: Director }) {
  const ref = useStackTable();
  const symbols = director.seats.map((s) => s.symbol);
  const { data: trades = [] } = useQuery({ queryKey: ["director-trades", director.slug], queryFn: () => loadOwnTrades(director.name, symbols), staleTime: STALE_MS });
  if (trades.length === 0) return null;
  const companies = new Map(director.seats.map((s) => [s.symbol, s.company]));
  return (
    <section aria-labelledby="trades" className="mt-10">
      <SectionHeading id="trades" title="Share dealings disclosed" subtitle="Dealings in these companies' shares disclosed under this name." />
      <Card className="mt-4 overflow-x-auto p-0">
        <table ref={ref} className="stack-table w-full text-sm">
          <caption className="sr-only">Share dealings disclosed by {director.name}</caption>
          <thead className="bg-muted/40 text-xs text-muted-foreground">
            <tr>
              <th scope="col" className="px-4 py-2.5 text-left font-medium">Company</th>
              <th scope="col" className="px-3 py-2.5 text-left font-medium">Dealing</th>
              <th scope="col" className="px-3 py-2.5 text-right font-medium">Shares</th>
              <th scope="col" className="px-3 py-2.5 text-right font-medium">Value</th>
              <th scope="col" className="px-4 py-2.5 text-right font-medium">Disclosed</th>
            </tr>
          </thead>
          <tbody>
            {trades.slice(0, TRADES_SHOWN).map((t) => {
              const href = webHref(t.xbrl_url);
              const day = t.disclosed_at ? filedDay(t.disclosed_at) : "—";
              return (
                <tr key={t.disclosure_id} className="border-t hover:bg-muted/30">
                  <th scope="row" className="px-4 py-2.5 text-left font-medium"><CompanyLink href={linkHref("stock", t.symbol)}>{shortCompanyName(companies.get(t.symbol) ?? t.symbol)}</CompanyLink></th>
                  <td className="px-3 py-2.5">{TRADE_LABELS[t.transaction]}{t.mode && <span className="block text-xs text-muted-foreground">{t.mode}</span>}</td>
                  <td className="px-3 py-2.5 text-right tabular-nums">{t.quantity === null ? "—" : t.quantity.toLocaleString("en-IN")}</td>
                  <td className="px-3 py-2.5 text-right tabular-nums">{t.value === null ? "—" : shortRupees(t.value)}</td>
                  <td className="whitespace-nowrap px-4 py-2.5 text-right tabular-nums">{href ? <a href={href} target="_blank" rel="noopener noreferrer nofollow" className="underline underline-offset-2 hover:text-secondary">{day}</a> : day}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </Card>
    </section>
  );
}

/** /directors/:slug: one person's listed boards, roles and committees, who else sits on them, and their disclosed share dealings. */
export default function DirectorPage() {
  const { slug = "" } = useParams();
  const query = useQuery({ queryKey: ["director", slug], queryFn: () => loadDirector(slug), staleTime: STALE_MS });
  const director = query.data;
  if (director === null) return <NotFound />;
  if (!director) {
    return (
      <DataPageShell path={directorPath(slug)} seoTitle="Director of listed companies" seoDescription="The listed boards a director sits on, with role, start date and committees." title="Director" crumb="Director" trail={TRAIL} description="Boards, roles and committees." noindex>
        <div data-list-state={query.isError ? "error" : "loading"}>
          {query.isError ? <Card className="p-8 text-center text-sm text-muted-foreground">This page could not be loaded. Please try again shortly.</Card>
            : <div className="space-y-4" aria-busy="true"><LoadingNotice label="Loading the director" /><Skeleton className="h-72 w-full" /></div>}
        </div>
      </DataPageShell>
    );
  }
  const reports = director.seats.map((s) => s.period_end).sort();
  const [first, last] = [filedMonth(reports[0]), filedMonth(reports[reports.length - 1])];
  return (
    <DataPageShell
      path={directorPath(director.slug)} seoTitle={directorTitle(director.name)} seoDescription={directorDescription(director)} noindex={!isIndexed(director)}
      title={director.name} crumb={director.name} trail={TRAIL} faq={FAQ}
      description={director.boards === 1 ? "On the board of one company listed on NSE." : `On the boards of ${director.boards} companies listed on NSE.`}
    >
      <div data-list-state="ready">
        <section aria-labelledby="boards">
          <SectionHeading id="boards" title="Listed boards" subtitle="Role, start date and committees at each company, as the company reported them." />
          <div className="mt-4"><Boards director={director} /></div>
          <p className="mt-3 text-xs text-muted-foreground"><span>From the companies' governance reports to NSE for the quarter to</span> <span>{first === last ? last : `${first} – ${last}`}</span>.</p>
        </section>
        {director.colleagues.length > 0 && (
          <section aria-labelledby="colleagues" className="mt-10">
            <SectionHeading id="colleagues" title="Often on the same boards" subtitle="Directors who share two or more of these boards." />
            <ul className="mt-4 flex flex-wrap gap-2 text-sm">
              {director.colleagues.map((c) => (
                <li key={c.slug}><Link to={directorPath(c.slug)} className="surface flex min-h-11 items-center gap-2 rounded-lg border bg-card px-3 py-2 hover:text-secondary"><span className="font-medium">{c.name}</span> <span className="tabular-nums text-muted-foreground">{`${c.shared} boards`}</span></Link></li>
              ))}
            </ul>
          </section>
        )}
        <Trades director={director} />
        <p className="mt-8 rounded-md bg-muted/50 px-4 py-3 text-xs text-muted-foreground">Seats on unlisted companies are not in these reports. For information only.</p>
      </div>
    </DataPageShell>
  );
}
