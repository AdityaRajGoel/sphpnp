import type { ReactNode } from "react";
import Header from "@/components/Header";
import PageHeader from "@/components/PageHeader";
import Footer from "@/components/Footer";
import VisibleBreadcrumbs from "@/components/VisibleBreadcrumbs";
import SEOHead from "@/components/SEOHead";
import StockTicker from "@/components/StockTicker";
import WhatsAppButton from "@/components/WhatsAppButton";
import FAQ from "@/components/FAQ";

type Faq = { q: string; a: string };
type Props = {
  seoTitle: string; seoDescription: string; path: string;
  title: string; description: string; crumb: string;
  trail?: { name: string; url: string }[]; faq?: Faq[]; actions?: ReactNode; children: ReactNode;
  /** For pages that search engines should leave out. */
  noindex?: boolean;
};

/** Page chrome for the plain data pages: head tags, header, breadcrumbs, title with a one-line "what this shows", optional FAQ, footer. */
export default function DataPageShell({ seoTitle, seoDescription, path, title, description, crumb, trail = [], faq, actions, children, noindex }: Props) {
  const crumbs = [{ name: "Home", url: "/" }, ...trail, { name: crumb }];
  return (
    <div className="min-h-svh bg-background">
      <SEOHead
        title={seoTitle} description={seoDescription} breadcrumbs={crumbs} noindex={noindex}
        faqItems={faq?.map((f) => ({ question: f.q, answer: f.a }))}
        jsonLd={{ "@type": "WebPage", name: title, url: `https://www.sphpnp.com${path}`, isAccessibleForFree: true }}
      />
      <Header />
      <StockTicker />
      <VisibleBreadcrumbs items={crumbs} />
      <main className="container mx-auto px-4 py-8 max-sm:pt-4">
        <PageHeader className="mb-6" title={title} description={description}>{actions}</PageHeader>
        {children}
      </main>
      {faq && <FAQ title="Questions and answers" subtitle="About the figures on this page." items={faq} />}
      <Footer />
      <WhatsAppButton />
    </div>
  );
}
