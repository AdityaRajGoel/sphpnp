import { useEffect } from "react";
import { Link, useLocation } from "react-router-dom";
import { motion } from "motion/react";
import Header from "@/components/Header";
import Footer from "@/components/Footer";
import SEOHead from "@/components/SEOHead";
import PageTransition from "@/components/PageTransition";
import MintingCoin from "@/components/motion/MintingCoin";
import { revealItem } from "@/lib/motion";

/** The pages most visitors arrive for, in the order the homepage sets them. */
const PAGES = [
  { to: "/ipo", name: "IPOs", note: "Every issue open, upcoming and listed, with dates, price bands and subscription." },
  { to: "/indices", name: "Indices", note: "The Nifty, the Sensex and the sector indices, each with its year of closes." },
  { to: "/screener", name: "Stock screener", note: "Over 2,000 NSE stocks, filtered by the numbers you choose." },
  { to: "/calculators", name: "Calculators", note: "SIP, lumpsum, margin, brokerage, tax and more." },
  { to: "/open-account", name: "Open an account", note: "Start the form here and finish it with us in Palika Bazaar, Panipat." },
  { to: "/contact", name: "Contact the office", note: "Phones, email, hours and directions." },
];

const NotFound = () => {
  const location = useLocation();

  useEffect(() => {
    console.error("404 Error: User attempted to access non-existent route:", location.pathname);
  }, [location.pathname]);

  return (
    <PageTransition>
      <SEOHead title="Page Not Found" description="The page you are looking for does not exist on Rajat Finance." noindex />
      <Header />
      <main id="main-content" className="container mx-auto px-4 pb-24 pt-16 md:pb-32 md:pt-24">
        <div className="grid gap-12 md:grid-cols-12">
          <div className="md:col-span-7">
            <motion.h1 className="font-heading text-[clamp(3rem,6vw,5.5rem)] leading-[0.98] text-foreground" {...revealItem(0)}>
              No page at this address
            </motion.h1>
            <motion.p className="mt-8 max-w-[46ch] font-sans text-xl leading-relaxed" {...revealItem(1)}>
              The link may be old or the address mistyped:{" "}
              <code className="break-words bg-muted py-0.5 pl-1.5 pr-0.5 font-sans text-lg">{location.pathname}</code>. These are the pages
              most people come for.
            </motion.p>
            <motion.div className="mt-10 flex flex-wrap items-center gap-6" {...revealItem(2)}>
              <Link to="/" className="pressable inline-flex min-h-[52px] items-center bg-secondary px-6 font-sans text-lg font-semibold text-secondary-foreground transition-colors hover:bg-secondary/90">
                Back to the homepage
              </Link>
              <button
                type="button"
                onClick={() => window.history.back()}
                className="font-sans text-lg font-semibold underline underline-offset-[6px] hover:text-secondary"
              >
                Go back one page
              </button>
            </motion.div>
          </div>
          <motion.figure className="m-0 flex flex-col items-center md:col-span-4 md:col-start-9 md:items-end" {...revealItem(1)}>
            <MintingCoin size={220} title="The Rajat Finance coin" />
            <figcaption className="mt-5 max-w-[30ch] text-center font-sans text-base text-muted-foreground md:text-right">
              Rajat means silver, and the rupee began as a silver coin.
            </figcaption>
          </motion.figure>
        </div>

        <nav aria-label="Popular pages" className="mt-20 md:mt-28">
          <ul className="grid gap-x-12 gap-y-10 md:grid-cols-2">
            {PAGES.map((p, i) => (
              <motion.li key={p.to} {...revealItem(i % 2)}>
                <Link to={p.to} className="group block">
                  <span className="font-heading text-[2rem] leading-tight underline decoration-transparent decoration-1 underline-offset-[6px] transition-colors group-hover:decoration-current">
                    {p.name}
                  </span>
                  <span className="mt-1 block max-w-[48ch] font-sans text-base text-muted-foreground">{p.note}</span>
                </Link>
              </motion.li>
            ))}
          </ul>
        </nav>
      </main>
      <Footer />
    </PageTransition>
  );
};

export default NotFound;
