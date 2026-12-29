import { useState, ReactNode } from "react";
import { useT } from "@/i18n/LanguageContext";
import { ExternalLink, Phone, Mail, ArrowUp, Github, Shield, AlertCircle, ChevronDown, ArrowRight } from "lucide-react";
import { motion } from "motion/react";
import BrandLogo from "@/components/BrandLogo";
import { WORDMARK } from "@/components/brand-paths.generated";
import { Link, useLocation } from "react-router-dom";

import { EASE_OUT, revealItem, revealSection } from "@/lib/motion";
import { openConsentSettings } from "@/lib/consent";
import { AP_DISCLOSURE, BRAND, BRAND_EMAILS, GRIEVANCE_EMAIL, PRIMARY_EMAIL, REGULATOR_LINKS } from "@/config/brand";
import ApDisclosure from "@/components/ApDisclosure";
type FooterLink = { label: string; href: string; external?: boolean; title?: string };

// Grouped as the header groups them, so a page sits in the same place in both.
const investLinks: FooterLink[] = [
  { label: "Our Services", href: "/services" },
  { label: "Open Account", href: "/open-account" },
  { label: "Pricing & Charges", href: "/pricing" },
  { label: "IPO Tracker", href: "/ipo" },
  { label: "Unlisted Shares", href: "/unlisted-space" },
  { label: "FDs & Bonds", href: "/products" },
  { label: "Depository Services", href: "/depository-services" },
  { label: "Mobile & Desktop Apps", href: "/apps" },
];

const marketLinks: FooterLink[] = [
  { label: "Market Pulse", href: "/market-pulse" },
  { label: "Indices", href: "/indices" },
  { label: "Commodities", href: "/commodities" },
  { label: "FII & DII Data", href: "/fii-dii-data" },
  { label: "Global Markets", href: "/global-markets" },
  { label: "Mutual Funds", href: "/mutual-funds" },
  { label: "ETFs", href: "/etfs" },
  { label: "Bonds", href: "/bonds" },
  { label: "REITs and InvITs", href: "/reits" },
  { label: "NPS", href: "/nps" },
];

const toolLinks: FooterLink[] = [
  { label: "Stock Screener", href: "/screener" },
  { label: "Orders & Deals", href: "/orders-and-deals" },
  { label: "Directors", href: "/directors" },
  { label: "F&O Dashboard", href: "/fno" },
  { label: "52-Week Tracker", href: "/52-week-tracker" },
  { label: "Brokerage Calculator", href: "/brokerage-calculator" },
  { label: "Margin Calculator", href: "/margin-calculator" },
  { label: "SIP Calculator", href: "/sip-calculator" },
  { label: "All Calculators", href: "/calculators" },
  { label: "Holiday Calendar", href: "/holidays" },
  { label: "Reports & Downloads", href: "/reports" },
];

const companyLinks: FooterLink[] = [
  { label: "About Us", href: "/about" },
  { label: "Our Team", href: "/team" },
  { label: "Careers", href: "/careers" },
  { label: "Contact Us", href: "/contact" },
  { label: "Learning Center", href: "/learn" },
  { label: "Help & Docs", href: "/help" },
];

const importantLinks: FooterLink[] = [
  { label: "Investor Corner", href: "/investor-corner" },
  // The stockbroker's investor charter, linked only once its URL is configured.
  ...(AP_DISCLOSURE.brokerInvestorCharterUrl ? [{ label: "Investor Charter", href: AP_DISCLOSURE.brokerInvestorCharterUrl, external: true }] : []),
  ...REGULATOR_LINKS.map((l) => ({ ...l, external: true })),
  { label: "Forms & Downloads", href: "/downloads" },
];

/* On a phone the legal row wraps, and text-high links stacked with no gap
   failed Lighthouse's touch-target check (PageSpeed, 18 Dec 2026): each is
   a full 44px row there instead. */
const LEGAL_LINK_CLASS = "tap-area inline-flex items-center transition-colors hover:text-secondary hover:underline max-md:min-h-11";

const LEGAL_LINKS: FooterLink[] = [
  { label: "Privacy Policy", href: "/privacy-policy" },
  { label: "Cookie Policy", href: "/cookie-policy" },
  { label: "Cookie Settings", href: "#cookies" },
  { label: "Terms of Use", href: "/terms" },
  { label: "Disclaimer", href: "/disclaimer" },
];

const socialLinks = [
  { href: `tel:${BRAND.phone.href}`, icon: Phone, label: "Phone" },
  { href: `mailto:${PRIMARY_EMAIL}`, icon: Mail, label: "Email" },
  // Source for this site. Not a social profile, but it shares the icon row
  // because it is the same kind of "go read more about us elsewhere" link.
  { href: BRAND.repoUrl, icon: Github, label: "Source code on GitHub" },
];

/** Startup Fame's own badges for this site's page there, one per theme; the images are served by them. */
const LISTING_BADGE = {
  href: "https://startupfa.me/s/rajat-finance?utm_source=www.sphpnp.com",
  images: [
    { src: "https://startupfa.me/badges/featured-badge.webp", shown: "dark:hidden" },
    { src: "https://startupfa.me/badge?t=classic&theme=dark", shown: "hidden dark:block" },
  ],
  alt: "Rajat Finance - Featured on Startup Fame",
} as const;

// Collapsible on mobile, always open on md+
const FooterColumn = ({
  title, open, onToggle, delay, children,
}: { title: string; open: boolean; onToggle: () => void; delay: number; children: ReactNode }) => (
  <motion.div
    {...revealSection}
    transition={{ duration: 0.5, delay }}
    className="max-md:border-t max-md:border-primary-foreground/10 max-md:last:border-b"
  >
    {/* Phones collapse the column, so the heading is a real button there; md+
        always shows it open and a button would be a tab stop that does nothing. */}
    <h3 className={`font-heading font-semibold md:mb-4 ${open ? "mb-2" : ""}`}>
      <button type="button" onClick={onToggle} aria-expanded={open} className="flex min-h-11 w-full items-center justify-between text-left md:hidden">
        {title}
        <ChevronDown className={`w-4 h-4 transition-transform ${open ? "rotate-180" : ""}`} aria-hidden />
      </button>
      <span className="hidden md:inline">{title}</span>
    </h3>
    <div className={open ? "block max-md:pb-4" : "hidden md:block"}>{children}</div>
  </motion.div>
);

const FOOTER_LINK_CLASS =
  "inline-flex min-h-6 items-center gap-1 text-primary-foreground/70 transition-colors hover:text-secondary max-md:min-h-11";

const FooterLinks = ({ links }: { links: FooterLink[] }) => (
  <ul className="text-sm md:space-y-1">
    {links.map((link) => (
      <li key={link.label} className="hover:translate-x-1 transition-transform">
        {link.external ? (
          <a
            href={link.href}
            target="_blank"
            rel="noopener noreferrer"
            title={link.title}
            className={FOOTER_LINK_CLASS}
          >
            {link.label}
            <ExternalLink className="w-3 h-3 opacity-50" />
          </a>
        ) : (
          <Link
            to={link.href}
            className={FOOTER_LINK_CLASS}
          >
            {link.label}
          </Link>
        )}
      </li>
    ))}
  </ul>
);

const ContactList = ({ label, items }: { label: string; items: { href: string; text: string }[] }) => (
  <ul aria-label={label} className="mt-2 flex flex-wrap gap-x-4 text-sm">
    {items.map((item) => (
      <li key={item.href}>
        <a href={item.href} className="inline-flex min-h-8 items-center transition-colors hover:text-secondary">{item.text}</a>
      </li>
    ))}
  </ul>
);

const Footer = () => {
  const { t } = useT();
  // The band links to /open-account; on that page and /contact it points back at itself.
  const { pathname } = useLocation();
  const showCtaBand = pathname !== "/" && pathname !== "/open-account" && pathname !== "/contact";
  const [openSections, setOpenSections] = useState<Record<string, boolean>>({});
  const toggleSection = (section: string) =>
    setOpenSections((prev) => ({ ...prev, [section]: !prev[section] }));

  const scrollToTop = () => window.scrollTo({ top: 0, behavior: "smooth" });

  return (
    <footer className="bg-hero text-primary-foreground relative overflow-hidden">
      {/* A still brand rule. It was an animated green-gold loop: motion with no
          information in it, on the one part of the page people read slowly. */}
      <div className="h-0.5 bg-secondary" aria-hidden />

      {/* CTA band - the footer's conversion anchor */}
      {showCtaBand && (
      <div>
        <div className="container mx-auto px-4 py-6 md:py-8">
          <motion.div
            className="flex flex-col md:flex-row items-center justify-between gap-4"
            {...revealItem()}
          >
            <div className="text-center md:text-left">
              <h2 className="font-heading text-2xl font-medium md:text-[1.75rem]">
                Open an account through our Panipat office
              </h2>
              <p className="mt-1 max-w-[60ch] text-base text-primary-foreground/75">
                The research here is free. When you want to trade, we open your account with our stockbroker, and you can call or visit
                us six days a week.
              </p>
            </div>
            <div className="flex items-center gap-3 flex-wrap justify-center">
              <a
                href={`tel:${BRAND.phone.href}`}
                className="inline-flex items-center gap-2 rounded-md border border-primary-foreground/25 hover:border-secondary hover:text-secondary px-4 py-2.5 text-sm font-semibold transition-colors"
              >
                <Phone className="w-4 h-4" /> {BRAND.phone.display}
              </a>
              <Link
                to="/open-account"
                className="inline-flex items-center gap-2 rounded-md bg-secondary hover:bg-secondary/90 text-secondary-foreground font-bold px-5 py-2.5 transition-transform"
              >
                {t("footer.ctaBand")} <ArrowRight className="w-4 h-4" />
              </Link>
            </div>
          </motion.div>
        </div>
      </div>
      )}

      <div className="container mx-auto px-4 py-8 md:py-12">
        {/* Phones: the four collapsed link groups stack as one tight list of 44px rows,
            divided by rules, instead of 84px apart (gap + heading margin). */}
        <div className="mb-8 grid gap-6 max-md:gap-y-0 md:grid-cols-4 md:gap-8 lg:grid-cols-6">
          {/* Brand and branch */}
          <motion.div {...revealSection} className="max-md:mb-6 md:col-span-4 lg:col-span-2 lg:pr-6">
            <BrandLogo tone="inverse" size={48} className="mb-4" />
            <p className="mb-5 max-w-xs text-sm text-primary-foreground/70">
              {BRAND.tagline}.
            </p>
            <h3 className="mb-2 font-heading text-sm font-semibold">{t("footer.col.branch")}</h3>
            <address className="text-sm not-italic text-primary-foreground/70">
              {BRAND.name}, {BRAND.address.street}, <br className="lg:max-xl:hidden" />{BRAND.address.locality} - {BRAND.address.postalCode}
            </address>
            <ContactList label="Phone numbers" items={BRAND.phones.map((ph) => ({ href: `tel:${ph.href}`, text: ph.display }))} />
            <ContactList label="E-mail addresses" items={BRAND_EMAILS.map((e) => ({ href: `mailto:${e}`, text: e }))} />
            <div className="mt-5 flex flex-wrap items-center gap-2.5">
              {socialLinks.map((item) => (
                <a
                  key={item.label}
                  href={item.href}
                  target={item.href.startsWith("http") ? "_blank" : undefined}
                  rel={item.href.startsWith("http") ? "noopener noreferrer" : undefined}
                  aria-label={item.label}
                  className="flex h-9 w-9 items-center justify-center rounded-full bg-primary-foreground/10 transition-[background-color,transform] duration-fast ease-out hover:bg-secondary"
                >
                  <item.icon className="h-4 w-4" aria-hidden />
                </a>
              ))}
            </div>
            <a href={LISTING_BADGE.href} target="_blank" rel="noopener" className="mt-5 inline-block rounded-lg">
              {/* Lazy, so the browser fetches only the one its theme shows. */}
              {LISTING_BADGE.images.map((image) => (
                <img key={image.src} src={image.src} alt={LISTING_BADGE.alt} width={171} height={54} loading="lazy" decoding="async" className={image.shown} />
              ))}
            </a>
          </motion.div>

          <FooterColumn title={t("footer.col.invest")} open={!!openSections.invest} onToggle={() => toggleSection("invest")} delay={0.05}>
            <FooterLinks links={investLinks} />
          </FooterColumn>
          <FooterColumn title={t("footer.col.markets")} open={!!openSections.markets} onToggle={() => toggleSection("markets")} delay={0.1}>
            <FooterLinks links={marketLinks} />
          </FooterColumn>
          <FooterColumn title={t("footer.col.tools")} open={!!openSections.tools} onToggle={() => toggleSection("tools")} delay={0.15}>
            <FooterLinks links={toolLinks} />
          </FooterColumn>
          {/* The two short groups share a column, so the four columns end near the same line. */}
          <div className="md:space-y-8">
            <FooterColumn title={t("footer.col.company")} open={!!openSections.company} onToggle={() => toggleSection("company")} delay={0.2}>
              <FooterLinks links={companyLinks} />
            </FooterColumn>
            <FooterColumn title={t("footer.col.important")} open={!!openSections.important} onToggle={() => toggleSection("important")} delay={0.2}>
              <FooterLinks links={importantLinks} />
            </FooterColumn>
          </div>
        </div>

        {/* Compliance & Grievance */}
        <motion.div
          className="pt-6 mb-6"
          {...revealItem()}
          transition={{ duration: 0.5, delay: 0.3 }}
        >
          <div className="grid md:grid-cols-2 gap-6">
            <div className="rounded-lg bg-primary-foreground/5 p-5">
              <div className="flex items-center gap-2 mb-2">
                <Shield className="w-4 h-4 text-secondary" />
                <h4 className="font-semibold text-sm">Who we act for</h4>
              </div>
              <ApDisclosure />
            </div>

            <div className="rounded-lg bg-primary-foreground/5 p-5">
              <div className="flex items-center gap-2 mb-2">
                <AlertCircle className="w-4 h-4 text-secondary" />
                <h4 className="font-semibold text-sm">Grievance Redressal</h4>
              </div>
              <p className="text-sm leading-relaxed text-primary-foreground/70">
                Grievances: <a href={`mailto:${GRIEVANCE_EMAIL}`} className="tap-area whitespace-nowrap transition-colors hover:text-secondary">{GRIEVANCE_EMAIL}</a>,{" "}
                <a href={`tel:${BRAND.phone.href}`} className="tap-area whitespace-nowrap transition-colors hover:text-secondary">{BRAND.phone.display}</a>.{" "}
                <span>Mon–Fri 9AM–6PM, Sat 9AM–4PM.</span>
              </p>
              <p className="mt-2 text-sm leading-relaxed text-primary-foreground/70">
                If your grievance is not resolved within 30 days, escalate it on{" "}
                <a href="https://scores.sebi.gov.in" target="_blank" rel="noopener noreferrer" className="text-secondary hover:underline font-semibold">
                  SEBI SCORES
                </a>{" "}
                or through{" "}
                <a href="https://smartodr.in/login" target="_blank" rel="noopener noreferrer" className="text-secondary hover:underline font-semibold">
                  SMART ODR
                </a>.
              </p>
            </div>
          </div>
        </motion.div>

        {/* The name at full width: the footer closes on the brand, not on a sitemap. */}
        {/* It rises out of the band's lower edge once, like a signature being set. */}
        <div className="mb-6 w-full overflow-hidden" aria-hidden>
          <motion.svg
            viewBox={WORDMARK.viewBox}
            className="block h-auto w-full fill-white/90"
            initial={{ y: "70%", opacity: 0 }}
            // motion-exempt: masked rise of the full-width wordmark, a far longer travel than the presets.
            whileInView={{ y: "0%", opacity: 1 }}
            viewport={{ once: true, amount: 0.5 }}
            transition={{ duration: 0.9, ease: EASE_OUT }}
          >
            <path d={WORDMARK.d} />
          </motion.svg>
        </div>

        {/* Bottom bar. The space under it is where the floating buttons rest at the end of a page (Ask AI,
            WhatsApp; higher on tablets, above the tab bar): they used to cover the copyright line. */}
        <div className="pt-6 md:pb-20 lg:pb-14">
          <div className="flex flex-col items-center justify-between gap-4 md:flex-row md:items-start">
            <div className="max-w-3xl text-center text-sm text-primary-foreground/60 md:text-left">
              <nav aria-label="Legal">
                <ul className="mb-2 flex flex-wrap justify-center gap-x-5 text-primary-foreground/70 md:justify-start">
                  {LEGAL_LINKS.map((l) => (
                    <li key={l.label}>
                      {l.href === "#cookies" ? (
                        <button type="button" onClick={openConsentSettings} className={LEGAL_LINK_CLASS}>{l.label}</button>
                      ) : l.external ? (
                        <a href={l.href} target="_blank" rel="noopener noreferrer" className={LEGAL_LINK_CLASS}>{l.label}</a>
                      ) : (
                        <Link to={l.href} className={LEGAL_LINK_CLASS}>{l.label}</Link>
                      )}
                    </li>
                  ))}
                </ul>
              </nav>
              {/* Compliance text must be readable: at /40 it measured 3.82:1. */}
              <p className="text-sm text-primary-foreground/75">
                Investments in securities market are subject to market risks. Read all related documents carefully before investing.
              </p>
              <p className="mt-2">
                © {new Date().getFullYear()} {BRAND.legalName}. Site content all rights reserved.{" "}
                <a href={BRAND.repoUrl} target="_blank" rel="noopener noreferrer" className="tap-area underline-offset-2 hover:underline">Source code (AGPL)</a>
                {" · "}
                <a href="/third-party-licenses.txt" className="tap-area underline-offset-2 hover:underline">Open-source licences</a>
              </p>
            </div>
            <button
              onClick={scrollToTop}
              aria-label="Scroll to top"
              className="w-10 h-10 bg-secondary/20 hover:bg-secondary rounded-full flex items-center justify-center text-primary-foreground transition-[color,background-color,border-color,transform] ease-out active:scale-[0.97]"
            >
              <ArrowUp className="w-5 h-5" />
            </button>
          </div>
        </div>
      </div>
    </footer>
  );
};

export default Footer;
