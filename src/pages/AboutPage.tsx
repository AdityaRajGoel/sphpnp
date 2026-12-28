import Header from "@/components/Header";
import Footer from "@/components/Footer";
import VisibleBreadcrumbs from "@/components/VisibleBreadcrumbs";
import About from "@/components/About";
import CoinStory from "@/components/about/CoinStory";
import HowItWorks from "@/components/HowItWorks";
import GoogleReviews from "@/components/GoogleReviews";
import ClientMarquee from "@/components/ClientMarquee";
import WhatsAppButton from "@/components/WhatsAppButton";
import ScrollProgress from "@/components/ScrollProgress";
import FAQ from "@/components/FAQ";
import SEOHead from "@/components/SEOHead";
import PageTransition from "@/components/PageTransition";
import { BRAND, PRIMARY_EMAIL } from "@/config/brand";

const aboutFAQs = [
  { q: "What is Rajat Finance?", a: "Rajat Finance is a Panipat firm and an Authorised Person (AP) of a SEBI-registered stockbroker. We help investors open and run trading and demat accounts with that broker, and we publish free market data, IPO information and research tools on this website." },
  { q: "Is Rajat Finance registered with SEBI?", a: "Rajat Finance is an Authorised Person, registered with the stock exchanges through its stockbroker. It is not itself a stockbroker, a Research Analyst or an Investment Adviser. The broker's name and our AP registration numbers are shown in the footer of every page." },
  { q: "Where is your office?", a: `${BRAND.address.street}, ${BRAND.address.locality} ${BRAND.address.postalCode}, ${BRAND.address.region}. You can call us on ${BRAND.phone.display}.` },
  { q: "How do I open a trading and demat account?", a: "Fill in the enquiry form on the Open Account page or visit our office. Accounts are opened with, and held by, our partner stockbroker; you will need your PAN, Aadhaar and bank details." },
  { q: "Do you give stock tips or recommendations?", a: "No. The site shows market data, screens, company fundamentals and model output for information and education. It does not tell anyone what to buy or sell." },
];

const AboutPage = () => {
  return (
    <PageTransition>
      <div className="min-h-svh bg-background">
      <SEOHead
        title="About Rajat Finance, Panipat"
        description="Rajat Finance is a Panipat firm and Authorised Person of a SEBI-registered stockbroker, publishing free market data, IPO tracking and research tools."
        breadcrumbs={[
          { name: "Home", url: "/" },
          { name: "About Us" },
        ]}
        faqItems={aboutFAQs.map(f => ({ question: f.q, answer: f.a }))}
        jsonLd={{
          "@type": "AboutPage",
          "name": "About Rajat Finance",
          "description": "Rajat Finance is a Panipat firm and Authorised Person of a SEBI-registered stockbroker.",
          "about": {
            "@type": "Organization",
            "name": "Rajat Finance",
            "legalName": BRAND.legalName,
            "url": "https://www.sphpnp.com",
            "logo": "https://www.sphpnp.com/logo.png",
            "telephone": "+919416400314",
            "email": PRIMARY_EMAIL,
            "address": {
              "@type": "PostalAddress",
              "streetAddress": "Shakuntala Complex, Palika Bazaar",
              "addressLocality": "Panipat",
              "addressRegion": "Haryana",
              "postalCode": "132103",
              "addressCountry": "IN"
            },
            "areaServed": "Panipat, Haryana"
            // aggregateRating + review removed: Google bars a business from
            // marking up its own reviews, and bars markup for content not
            // rendered on the page. These were both.
          }
        }}
      />
      <ScrollProgress />
      <Header />
      <VisibleBreadcrumbs items={[{ name: "Home", url: "/" }, { name: "About Us" }]} />
      <main>
      <About />
      <CoinStory />
      <HowItWorks />
      <ClientMarquee />
      <GoogleReviews />
      <FAQ
        title="About Rajat Finance"
        subtitle="Common questions about our firm and services"
        items={aboutFAQs}
      />
      </main>
      <Footer />
      <WhatsAppButton />
      </div>
    </PageTransition>
  );
};

export default AboutPage;
