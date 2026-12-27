import { useQuery } from "@tanstack/react-query";
import { Link } from "react-router-dom";
import CompanyUpdates from "@/components/early/CompanyUpdates";
import SectorTable from "@/components/early/SectorTable";
import FAQ from "@/components/FAQ";
import Footer from "@/components/Footer";
import Header from "@/components/Header";
import PageHeader from "@/components/PageHeader";
import SEOHead from "@/components/SEOHead";
import StockTicker from "@/components/StockTicker";
import VisibleBreadcrumbs from "@/components/VisibleBreadcrumbs";
import WhatsAppButton from "@/components/WhatsAppButton";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { LoadingNotice } from "@/components/ui/loading-notice";
import SectionHeader from "@/components/ui/section-header";
import { Skeleton } from "@/components/ui/skeleton";
import { SECTORS, getCompanyUpdates, getIndicators, getResultDates } from "@/lib/early-numbers";
import { istToday } from "@/lib/market-data";
import { addDays } from "@/lib/results-calendar";

const HOUR = 60 * 60_000;
const UPDATES_SINCE_DAYS = 45;
const UPDATES_SHOWN = 15;
const CRUMBS = [{ name: "Home", url: "/" }, { name: "Market Pulse", url: "/market-pulse" }, { name: "Before the results" }];

const FAQ_ITEMS = [
  { q: "Where do these figures come from?", a: "Life insurers' premium is published by the Life Insurance Council, general insurers' by the General Insurance Council, card figures by the Reserve Bank of India, fund house assets by the Association of Mutual Funds in India and vehicle registrations by the Federation of Automobile Dealers Associations. Company updates are the companies' own filings with BSE." },
  { q: "Do these figures predict a company's profit?", a: "No. They show one part of the business, such as premium sold or vehicles registered. Costs, claims, bad loans, investment returns and tax are known only when the company reports its results." },
  { q: "Why are the months different for each group?", a: "Each body publishes on its own timetable. Vehicle and premium figures come out within weeks of a month ending, card figures about two months later, and fund house averages once a quarter." },
  { q: "Why do vehicle registrations differ from the sales a company announces?", a: "A registration is counted when a buyer registers the vehicle. Companies announce what they sent to dealers, and usually add exports. Before a festival dealers stock up, so the company's number rises first and registrations follow." },
  { q: "What is a business update?", a: "Some companies tell the exchange how a month or quarter went before their full results: a carmaker's sales, a bank's loans and deposits, a miner's output. These numbers are usually provisional and can change in the audited results." },
];

/** /before-results: official monthly and quarterly figures that are out ahead of companies' results. */
export default function BeforeResultsPage() {
  const today = istToday();
  const since = addDays(today, -UPDATES_SINCE_DAYS);
  const indicators = useQuery({ queryKey: ["company-indicators"], queryFn: () => getIndicators(), staleTime: HOUR, retry: 1 });
  const dates = useQuery({ queryKey: ["early-result-dates", today], queryFn: () => getResultDates(today), staleTime: HOUR, retry: 1 });
  const filed = useQuery({ queryKey: ["company-updates", since], queryFn: () => getCompanyUpdates(since), staleTime: HOUR, retry: 1 });
  const rows = indicators.data ?? [];
  const updates = filed.data ?? [];
  const state = indicators.isError ? "failed" : indicators.isPending || filed.isPending ? "loading" : "ready";

  return (
    <div className="min-h-svh bg-background">
      <SEOHead
        title="Before the Results: Early Figures of Listed Companies"
        description="Vehicle registrations, insurance premium, card spending and fund assets already published for the quarter, company by company, with a year earlier."
        breadcrumbs={CRUMBS}
        faqItems={FAQ_ITEMS.map((f) => ({ question: f.q, answer: f.a }))}
      />
      <Header />
      <StockTicker />
      <VisibleBreadcrumbs items={CRUMBS} />
      <main className="container mx-auto px-4 py-8 max-sm:pt-4" data-list-state={state}>
        <PageHeader eyebrow="Research"
          title="Before the results"
          description="Regulators and industry bodies publish figures about many companies weeks before their quarterly results. Here is the quarter so far, beside the same months a year earlier."
        />
        <nav aria-label="On this page" className="mt-4 flex flex-wrap gap-2">
          {[...SECTORS.map((s) => [s.id, s.title]), ["updates", "Company updates"]].map(([id, title]) => (
            <a key={id} href={`#${id}-heading`} className="inline-flex min-h-11 items-center rounded-md border border-border bg-card px-3 text-sm font-medium transition-colors hover:border-secondary md:min-h-9">{title}</a>
          ))}
        </nav>

        {indicators.isPending ? (
          <div className="mt-8 space-y-4" aria-busy="true"><LoadingNotice label="Loading early figures" /><Skeleton className="h-64 w-full" /><Skeleton className="h-64 w-full" /></div>
        ) : indicators.isError ? (
          <Card className="mt-8 p-6 text-center text-sm text-muted-foreground">
            The figures could not be loaded right now.
            <Button variant="outline" size="sm" className="ml-3 h-11 md:h-9" onClick={() => void indicators.refetch()}>Try again</Button>
          </Card>
        ) : (
          SECTORS.map((sector) => <SectorTable key={sector.id} sector={sector} rows={rows} dates={dates.data} />)
        )}

        {updates.length > 0 && (
          <section aria-labelledby="updates-heading" className="mt-10">
            <SectionHeader compact id="updates-heading" title="Company updates" className="mb-4"
              description="Sales, output, loans and deposits that companies reported to BSE themselves in the last 45 days. Open a filing to read the figures." />
            <CompanyUpdates updates={updates} shown={UPDATES_SHOWN} named />
          </section>
        )}

        <p className="mt-8 max-w-prose text-xs text-muted-foreground">
          Figures are as published, and some are provisional. They show part of a business and are not a forecast of results, investment advice or a recommendation to buy or sell any security.
          See the <Link to="/results-calendar" className="underline underline-offset-4 hover:text-secondary">results calendar</Link> for board meeting dates.
          What each figure leaves out is explained in <Link to="/learn/figures-before-quarterly-results" className="underline underline-offset-4 hover:text-secondary">what you can know before the results</Link>.
        </p>
      </main>
      <FAQ title="Before the results: common questions" subtitle="About the figures on this page." items={FAQ_ITEMS} />
      <Footer />
      <WhatsAppButton />
    </div>
  );
}
