import Header from "@/components/Header";
import Footer from "@/components/Footer";
import VisibleBreadcrumbs from "@/components/VisibleBreadcrumbs";
import Services from "@/components/Services";
import FeatureStory from "@/components/FeatureStory";
import { SERVICE_STORIES } from "@/data/feature-stories";
import InvestmentTools from "@/components/InvestmentTools";
import SIPCalculator from "@/components/SIPCalculator";
import WhatsAppButton from "@/components/WhatsAppButton";
import ScrollProgress from "@/components/ScrollProgress";
import SEOHead from "@/components/SEOHead";
import PageTransition from "@/components/PageTransition";

const ServicesPage = () => {
  return (
    <PageTransition>
      <div className="min-h-svh bg-background">
      <SEOHead
        title="Stock Broking Services in Panipat"
        description="Equity trading, mutual funds, SIP, IPO applications, F&O, commodities and unlisted shares in Panipat, with an Authorised Person in Panipat."
        breadcrumbs={[
          { name: "Home", url: "/" },
          { name: "Services" },
        ]}
        faqItems={[
          { question: "What financial services does Rajat Finance offer?", answer: "Rajat Finance offers equity trading, mutual funds & SIPs, IPO applications, F&O trading, commodities (MCX), currency trading, unlisted shares, and depository (Demat) services." },
          { question: "Is Rajat Finance a SEBI-registered broker?", answer: "No. Rajat Finance is an Authorised Person (AP) of Shri Parasram Holdings Pvt. Ltd., a SEBI-registered stockbroker. Accounts opened through us are held with that stockbroker." },
          { question: "Can I start a SIP with a small amount?", answer: "Yes, you can start a Systematic Investment Plan (SIP) with as little as ₹500 per month through Rajat Finance." },
          { question: "Do you offer F&O trading services?", answer: "Yes, we offer Futures & Options trading on NSE with competitive brokerage rates and risk management support from our experienced team." },
          { question: "How do I apply for an IPO through Rajat Finance?", answer: "You can apply for IPOs using the ASBA/UPI block mechanism through your linked bank account. Our team guides you through the entire process." },
        ]}
        jsonLd={{
          "@type": "ItemList",
          "name": "Financial Services by Rajat Finance",
          "description": "Financial services offered by Rajat Finance, an Authorised Person of a SEBI-registered stockbroker, from its office in Panipat, Haryana, open since 1997.",
          "numberOfItems": 8,
          "itemListElement": [
            {
              "@type": "ListItem",
              "position": 1,
              "item": {
                "@type": "Service",
                "name": "Equity Trading",
                "description": "Buy and sell stocks on NSE and BSE with competitive brokerage rates.",
                "provider": { "@type": "Organization", "name": "Rajat Finance" },
                "serviceType": "Equity Trading",
                "areaServed": "Panipat, Haryana"
              }
            },
            {
              "@type": "ListItem",
              "position": 2,
              "item": {
                "@type": "Service",
                "name": "Mutual Fund Investments",
                "description": "Invest in direct and regular mutual funds with SIP options starting from ₹500/month.",
                "provider": { "@type": "Organization", "name": "Rajat Finance" },
                "serviceType": "Mutual Fund Distribution",
                "areaServed": "Panipat, Haryana"
              }
            },
            {
              "@type": "ListItem",
              "position": 3,
              "item": {
                "@type": "Service",
                "name": "IPO Applications",
                "description": "Apply for upcoming IPOs with ASBA/UPI block mechanism directly through your bank account.",
                "provider": { "@type": "Organization", "name": "Rajat Finance" },
                "serviceType": "IPO Application Services",
                "areaServed": "Panipat, Haryana"
              }
            },
            {
              "@type": "ListItem",
              "position": 4,
              "item": {
                "@type": "Service",
                "name": "F&O Trading",
                "description": "Trade index and stock futures and options on NSE.",
                "provider": { "@type": "Organization", "name": "Rajat Finance" },
                "serviceType": "Derivatives Trading",
                "areaServed": "Panipat, Haryana"
              }
            },
            {
              "@type": "ListItem",
              "position": 5,
              "item": {
                "@type": "Service",
                "name": "Commodities Trading",
                "description": "Trade gold, silver, crude oil, natural gas and base metals on MCX.",
                "provider": { "@type": "Organization", "name": "Rajat Finance" },
                "serviceType": "Commodity Trading",
                "areaServed": "Panipat, Haryana"
              }
            },
            {
              "@type": "ListItem",
              "position": 6,
              "item": {
                "@type": "Service",
                "name": "Unlisted Shares",
                "description": "Buy and sell pre-IPO and unlisted company shares through Rajat Finance's Unlisted Space.",
                "provider": { "@type": "Organization", "name": "Rajat Finance" },
                "serviceType": "Unlisted Securities Trading",
                "areaServed": "India"
              }
            },
            {
              "@type": "ListItem",
              "position": 7,
              "item": {
                "@type": "Service",
                "name": "Demat Account Opening",
                "description": "Open a Demat and trading account with NSDL or CDSL as depository.",
                "provider": { "@type": "Organization", "name": "Rajat Finance" },
                "serviceType": "Depository Participant Services",
                "areaServed": "Panipat, Haryana"
              }
            },
            {
              "@type": "ListItem",
              "position": 8,
              "item": {
                "@type": "Service",
                "name": "Market Research Tools",
                "description": "Stock screener, index, mutual fund and commodity research pages built from exchange and AMFI data.",
                "provider": { "@type": "Organization", "name": "Rajat Finance" },
                "serviceType": "Market Data and Research Tools",
                "areaServed": "Panipat, Haryana"
              }
            }
          ]
        }}
      />
      <ScrollProgress />
      <Header />
      <VisibleBreadcrumbs items={[{ name: "Home", url: "/" }, { name: "Services" }]} />
      <main>
      <Services />
      <FeatureStory
        id="how-we-help"
        eyebrow="Every service, explained"
        heading="What you can do with Rajat Finance"
        intro="One office, one relationship, every part of your investing life - here is how each service works."
        items={SERVICE_STORIES}
      />
      <InvestmentTools />
      <SIPCalculator />
      </main>
      <Footer />
      <WhatsAppButton />
      </div>
    </PageTransition>
  );
};

export default ServicesPage;
