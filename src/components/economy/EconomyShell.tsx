import type { ReactNode } from "react";
import Header from "@/components/Header";
import PageHeader from "@/components/PageHeader";
import Footer from "@/components/Footer";
import VisibleBreadcrumbs from "@/components/VisibleBreadcrumbs";
import SEOHead from "@/components/SEOHead";
import StockTicker from "@/components/StockTicker";
import WhatsAppButton from "@/components/WhatsAppButton";
import FAQ from "@/components/FAQ";

export type FaqEntry = { q: string; a: string };
type Crumb = { name: string; url?: string };

type Props = {
  seoTitle: string;
  seoDescription: string;
  title: string;
  description: string;
  crumbs: Crumb[];
  faq: FaqEntry[];
  faqTitle: string;
  dataset: { name: string; description: string; url: string; isBasedOn: string[] };
  children: ReactNode;
};

/** The chrome shared by the economy pages: head tags with FAQ and dataset markup, header, breadcrumbs, title, FAQ, footer. */
export default function EconomyShell({ seoTitle, seoDescription, title, description, crumbs, faq, faqTitle, dataset, children }: Props) {
  return (
    <div className="min-h-svh bg-background">
      <SEOHead
        title={seoTitle}
        description={seoDescription}
        breadcrumbs={crumbs}
        faqItems={faq.map((f) => ({ question: f.q, answer: f.a }))}
        jsonLd={{
          "@type": "Dataset",
          name: dataset.name,
          description: dataset.description,
          url: dataset.url,
          isBasedOn: dataset.isBasedOn,
          creator: { "@type": "Organization", name: "Rajat Finance", url: "https://www.sphpnp.com" },
          isAccessibleForFree: true,
          spatialCoverage: "India",
        }}
      />
      <Header />
      <StockTicker />
      <VisibleBreadcrumbs items={crumbs} />
      <main className="container mx-auto px-4 py-8 max-sm:pt-4">
        <PageHeader eyebrow="Economy" title={title} description={description} />
        {children}
      </main>
      <FAQ title={faqTitle} subtitle="About the figures on this page." items={faq} />
      <Footer />
      <WhatsAppButton />
    </div>
  );
}
