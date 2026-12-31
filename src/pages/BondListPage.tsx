import { useDeferredValue, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import DataPageShell from "@/components/DataPageShell";
import BondNotes from "@/components/bonds/BondNotes";
import BondTable from "@/components/bonds/BondTable";
import BondTabs from "@/components/bonds/BondTabs";
import { EmptyState } from "@/components/markets/chart-kit";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { LoadingNotice } from "@/components/ui/loading-notice";
import { segmentItem, segmentTrack } from "@/components/ui/segmented";
import { Skeleton } from "@/components/ui/skeleton";
import { bondPath, type BondSection } from "@/lib/bond-sections";
import { BOND_SORTS, fetchBonds, type BondSort } from "@/lib/bonds";
import type { BondKind } from "../../supabase/functions/_shared/nse-bonds";

const STALE_MS = 30 * 60_000;
const PAGE = 50;

const SEO: Record<BondKind, { title: string; description: string }> = {
  government: { title: "Government Bonds (G-Secs): Price, Yield and Maturity", description: "Every Government of India bond listed on NSE with its coupon, maturity date, last traded price and yield to maturity." },
  treasury_bill: { title: "Treasury Bills on NSE: Price, Yield and Maturity", description: "91, 182 and 364-day treasury bills listed on NSE with their maturity dates, last traded prices and yields." },
  state: { title: "State Government Bonds (SDLs): Price and Yield", description: "Bonds of every Indian state listed on NSE with the coupon, maturity date, last traded price and yield to maturity." },
  company: { title: "Company Bonds and NCDs on NSE: Price and Coupon", description: "Company bonds and debentures listed on NSE with the coupon, maturity date, last traded price and the price per ₹100 owed." },
};

const FAQ_BY_KIND: Record<BondKind, { q: string; a: string }[]> = {
  government: [
    { q: "How do I read a name like 667GS2035?", a: "The first digits are the coupon and the last four the year of repayment: 667GS2035 pays 6.67% a year and is repaid in 2035. GR in the middle marks a green bond, whose money goes to climate projects." },
    { q: "When is the interest paid?", a: "Twice a year, on the day and month the bond matures and six months from it. A bond repaid on 15 December pays every 15 June and 15 December." },
    { q: "What is a strip?", a: "One payment cut out of a government bond and sold by itself. It pays no interest: you buy it below face value and get the face value on its date." },
  ],
  treasury_bill: [
    { q: "How do I read a name like 364D070127?", a: "364 is the length in days when it was sold, and 070127 is the day it is repaid: 7 January 2027." },
    { q: "How does a treasury bill earn anything without interest?", a: "It is sold for less than ₹100 and repaid at ₹100. The difference is the return." },
  ],
  state: [
    { q: "How do state bonds differ from Government of India bonds?", a: "The borrower is a state, and the yield is usually a little higher. Interest is paid twice a year in the same way, and the Reserve Bank of India manages the borrowing for both." },
    { q: "Why do so few state bonds trade?", a: "Banks, insurers and provident funds buy most of them and hold them to maturity. Many go weeks without a trade on NSE." },
  ],
  company: [
    { q: "What does the price per ₹100 owed mean?", a: "Bonds come with face values from ₹100 to ₹1 lakh. Dividing the price by what the company still owes on one bond puts them all on one scale. Above ₹100 can mean interest has built up, or that the coupon is higher than new bonds pay." },
    { q: "Why is there no yield?", a: "A yield needs the dates interest is paid on, and NSE's list does not carry them for company bonds. A guess could be wrong by a full percentage point, so it is left out." },
    { q: "Where do I find the credit rating?", a: "Under the bond's name, where an agency has filed one with NSE, with the date of the filing. Where it says Not on record, look on the website of the agency that rated it, such as CRISIL, ICRA, CARE or India Ratings." },
  ],
};

/** One kind of bond: everything NSE lists, searchable, the ones that traded first. */
export default function BondListPage({ section }: { section: BondSection }) {
  // A link to one borrower ("?q=REC Limited") shows all its bonds, most of which rarely trade.
  const [params] = useSearchParams();
  const [term, setTerm] = useState(params.get("q") ?? "");
  const [tradedOnly, setTradedOnly] = useState(!params.has("q"));
  const [sort, setSort] = useState<BondSort>("traded");
  const [limit, setLimit] = useState(PAGE);
  // The site search can lead here again, for another borrower, while the page is open.
  const asked = params.get("q");
  const [followed, setFollowed] = useState(asked);
  if (asked !== followed) {
    setFollowed(asked);
    setTerm(asked ?? "");
    setTradedOnly(asked === null);
    setSort("traded");
    setLimit(PAGE);
  }
  const word = useDeferredValue(term);
  const q = useQuery({
    queryKey: ["bonds", section.kind, word, tradedOnly, sort, limit], staleTime: STALE_MS, placeholderData: keepPreviousData,
    queryFn: () => fetchBonds({ kind: section.kind, term: word, tradedOnly, sort, limit }),
  });
  const change = (fn: () => void) => () => { fn(); setLimit(PAGE); };
  const sorts = BOND_SORTS.filter((s) => (section.kind !== "treasury_bill" || s.id !== "coupon") && (tradedOnly || s.id !== "traded"));
  const seo = SEO[section.kind];
  return (
    <DataPageShell path={bondPath(section)} seoTitle={seo.title} seoDescription={seo.description} title={section.title} description={section.about} crumb={section.title} trail={[{ name: "Bonds", url: "/bonds" }]} faq={FAQ_BY_KIND[section.kind]}>
      <BondTabs />
      <div className="flex flex-wrap items-end gap-x-5 gap-y-3">
        <div role="group" aria-label="Which bonds" className={segmentTrack}>
          <button type="button" aria-pressed={tradedOnly} className={segmentItem(tradedOnly)} onClick={change(() => { setTradedOnly(true); setSort("traded"); })}>With a price</button>
          <button type="button" aria-pressed={!tradedOnly} className={segmentItem(!tradedOnly)} onClick={change(() => { setTradedOnly(false); setSort("matures"); })}>All listed</button>
        </div>
        <div role="group" aria-label="Sort by" className={`${segmentTrack} max-w-full overflow-x-auto`}>
          {sorts.map((s) => <button key={s.id} type="button" aria-pressed={sort === s.id} className={segmentItem(sort === s.id)} onClick={change(() => setSort(s.id))}>{s.label}</button>)}
        </div>
        <div className="flex w-full flex-col gap-1 sm:w-72">
          <label htmlFor="bond-search" className="text-xs font-medium text-muted-foreground">{section.kind === "company" ? "Company or symbol" : section.kind === "state" ? "State or symbol" : "Symbol"}</label>
          <Input id="bond-search" type="search" value={term} onChange={(e) => { setTerm(e.target.value); setLimit(PAGE); }} maxLength={60} autoComplete="off" className="h-11 md:h-10" />
        </div>
      </div>
      <section aria-labelledby="bond-count" className="mt-6" data-list-state={q.isError ? "error" : q.isPending ? "loading" : "ready"}>
        <h2 id="bond-count" aria-live="polite" className="mb-2 text-base font-semibold">{q.data ? `${q.data.total.toLocaleString("en-IN")} ${q.data.total === 1 ? section.one : `${section.one}s`}` : "Loading bonds"}</h2>
        {q.isError ? <Card className="p-8 text-center text-sm text-muted-foreground">The bond list could not be loaded. Please try again shortly.</Card>
          : q.isPending ? <div className="space-y-4" aria-busy="true"><LoadingNotice label="Loading bonds" /><Skeleton className="h-96 w-full" /></div>
          : q.data.rows.length === 0 ? <EmptyState text={tradedOnly ? "No bond with a price matches. Try All listed." : "No listed bond matches that search."} />
          : <BondTable bonds={q.data.rows} kind={section.kind} caption={section.title} />}
        {q.data && q.data.total > q.data.rows.length && <Button variant="outline" className="mt-3" onClick={() => setLimit((n) => n + PAGE)}>Show {Math.min(PAGE, q.data.total - q.data.rows.length)} more</Button>}
      </section>
      <BondNotes kind={section.kind} />
    </DataPageShell>
  );
}

