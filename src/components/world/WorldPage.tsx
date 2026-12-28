import type { ReactNode } from "react";
import { Link } from "react-router-dom";
import { Globe2 } from "lucide-react";
import Header from "@/components/Header";
import PageHeader from "@/components/PageHeader";
import Footer from "@/components/Footer";
import VisibleBreadcrumbs from "@/components/VisibleBreadcrumbs";
import SEOHead from "@/components/SEOHead";
import WhatsAppButton from "@/components/WhatsAppButton";
import FAQ from "@/components/FAQ";
import WorldNav from "@/components/world/WorldNav";
import type { Faq } from "@/lib/market-page-copy";
import { WORLD_HREF, marketHref, type Market } from "@/lib/market-pages";

export type PageState = "loading" | "ready" | "failed";
/** What a page's main list says about the page as a whole. */
export const stateOf = (query: { isLoading: boolean; data: unknown }): PageState => (query.isLoading ? "loading" : query.data ? "ready" : "failed");

type Props = {
  title: string;
  seoTitle: string;
  description: string;
  /** Under the title; the search description when left out. */
  lead?: ReactNode;
  market?: Market | null;
  /** The last crumb. */
  crumb: string;
  parent?: { name: string; url: string };
  state: PageState;
  stats?: ReactNode;
  updatedAt?: string;
  faq?: Faq[];
  noindex?: boolean;
  /** Where the figures come from, as a sentence; Yahoo Finance's prices when left out. */
  source?: string;
  children: ReactNode;
};

/** The frame of the pages under /global-markets: title, section bar, content, sources. */
export default function WorldPage({ title, seoTitle, description, lead, market = null, crumb, parent, state, stats, updatedAt, faq = [], noindex, source = "Prices, company figures and results dates from Yahoo Finance, collected after each market closes.", children }: Props) {
  const crumbs = [
    { name: "Home", url: "/" },
    { name: "Global markets", url: WORLD_HREF },
    ...(market ? [{ name: market.label, url: marketHref(market.slug) }] : []),
    ...(parent ? [parent] : []),
    { name: crumb },
  ];
  return (
    <div className="min-h-svh bg-background">
      <SEOHead title={seoTitle} description={description} dateModified={updatedAt} breadcrumbs={crumbs} faqItems={faq.length > 0 ? faq.map((f) => ({ question: f.q, answer: f.a })) : undefined} noindex={noindex} />
      <Header />
      <VisibleBreadcrumbs items={crumbs} />
      <main id="main-content" className="container mx-auto px-4 py-8 max-sm:pt-4" data-list-state={state}>
        <PageHeader className="mb-4" eyebrow={<><Globe2 className="h-3.5 w-3.5" aria-hidden /> Global markets</>} title={title} description={lead ?? description}>{stats}</PageHeader>
        <WorldNav market={market} />
        {children}
        <p className="mt-10 text-xs text-muted-foreground">
          <span>{source}</span> Market data, not investment advice. See also{" "}
          <Link to={`${WORLD_HREF}/invest`} className="underline underline-offset-4 hover:text-secondary">how to invest abroad from India</Link>.
        </p>
      </main>
      {faq.length > 0 && <FAQ title="Common questions" subtitle="About the figures on this page." items={faq} />}
      <Footer />
      <WhatsAppButton />
    </div>
  );
}
