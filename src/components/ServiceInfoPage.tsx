import type { ReactNode } from "react";
import { Link } from "react-router-dom";
import { ArrowRight, Phone } from "lucide-react";
import Header from "@/components/Header";
import Footer from "@/components/Footer";
import PageHeader from "@/components/PageHeader";
import SEOHead from "@/components/SEOHead";
import VisibleBreadcrumbs from "@/components/VisibleBreadcrumbs";
import PageTransition from "@/components/PageTransition";
import WhatsAppButton from "@/components/WhatsAppButton";
import ApDisclosure from "@/components/ApDisclosure";
import { Button } from "@/components/ui/button";
import { BRAND } from "@/config/brand";

export type InfoSection = { title: string; body: ReactNode };

type Props = {
  seoTitle: string;
  seoDescription: string;
  crumb: string;
  eyebrow: ReactNode;
  title: string;
  intro: ReactNode;
  sections: InfoSection[];
  /** What the visitor should do next; defaults to talking to the office. */
  ctaLabel?: string;
  ctaHref?: string;
};

/**
 * The pages about an account's plumbing (apps, payments, demat, forms). Those services
 * are the stockbroker's, so each page explains how the thing works and how Rajat Finance
 * helps, names no broker product, links to none, and ends with the AP disclosure.
 */
const ServiceInfoPage = ({ seoTitle, seoDescription, crumb, eyebrow, title, intro, sections, ctaLabel = "Talk to us", ctaHref = "/contact#contact-form" }: Props) => (
  <PageTransition>
    <div className="min-h-svh bg-background">
      <SEOHead title={seoTitle} description={seoDescription} breadcrumbs={[{ name: "Home", url: "/" }, { name: crumb }]} />
      <Header />
      <VisibleBreadcrumbs items={[{ name: "Home", url: "/" }, { name: crumb }]} />
      <main className="container mx-auto max-w-4xl px-4 py-8 max-sm:pt-4">
        <PageHeader className="mb-8" eyebrow={eyebrow} title={title} description={intro}>
          <Button asChild className="bg-secondary font-semibold text-secondary-foreground hover:bg-secondary/90">
            <Link to={ctaHref}>{ctaLabel} <ArrowRight className="ml-1.5 h-4 w-4" aria-hidden /></Link>
          </Button>
          <Button asChild variant="outline">
            <a href={`tel:${BRAND.phone.href}`}><Phone className="mr-1.5 h-4 w-4" aria-hidden />{BRAND.phone.display}</a>
          </Button>
        </PageHeader>

        <div className="grid gap-4 md:grid-cols-2">
          {sections.map((s) => (
            <section key={s.title} className="rounded-2xl bg-card p-6">
              <h2 className="font-heading text-lg font-semibold text-foreground">{s.title}</h2>
              <div className="mt-2 text-sm leading-relaxed text-muted-foreground">{s.body}</div>
            </section>
          ))}
        </div>

        <div className="mt-8 rounded-2xl bg-muted/40 p-5">
          <ApDisclosure tone="light" />
        </div>
      </main>
      <Footer />
      <WhatsAppButton />
    </div>
  </PageTransition>
);

export default ServiceInfoPage;
