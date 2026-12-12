/**
 * Who this site belongs to. Every page, title, footer, structured-data block and
 * form reads the brand from here, so a name, number or address changes in one place.
 *
 * Rajat Finance is an Authorised Person (AP) of Shri Parasram Holdings Pvt. Ltd., not
 * its branch. Parasram has asked that the site carry none of its branding: no logo,
 * links, forms, apps, registration numbers or branch identity. What remains is the
 * one line the AP rules require: Rajat Finance is an AP of Shri Parasram Holdings,
 * as plain text, plus Rajat Finance's own AP numbers once added (docs/rebrand-plan.md).
 * The office address, phones, emails and Google Business Profile are Rajat Finance's.
 */

export const BRAND = {
  name: "Rajat Finance",
  /** As registered. Confirm the exact legal name and entity type before launch. */
  legalName: "Rajat Finance",
  tagline: "Markets, research and IPOs, from Panipat",
  /** Short line under the wordmark. */
  descriptor: "Indian markets, IPOs and research",
  url: "https://www.sphpnp.com",
  /** Public source code (AGPL-3.0). */
  repoUrl: "https://github.com/AdityaRajGoel/sphpnp",
  logo: "/logo.png",
  city: "Panipat",
  region: "Haryana",
  country: "IN",
  address: {
    street: "Shakuntala Complex, Palika Bazaar",
    locality: "Panipat",
    region: "Haryana",
    postalCode: "132103",
    geo: { latitude: 29.3909, longitude: 76.9635 },
  },
  phone: { display: "+91 94164 00314", href: "+919416400314" },
  /** Every office number, primary first. */
  phones: [
    { display: "+91 94164 00314", href: "+919416400314" },
    { display: "+91 99997 90011", href: "+919999790011" },
    { display: "+91 94164 00277", href: "+919416400277" },
  ],
  whatsapp: "919416400314",
} as const;

/** Site titles: appended to a page title while it still fits in 60 characters. */
export const TITLE_SUFFIX = ` | ${BRAND.name}`;

/** The office's email addresses, primary first. */
export const BRAND_EMAILS = ["rajat@sphpnp.com", "anil@sphpnp.com", "ajay@sphpnp.com"] as const;
export const PRIMARY_EMAIL = BRAND_EMAILS[0];

/** For grievances about this site and its services. */
export const GRIEVANCE_EMAIL = PRIMARY_EMAIL;

export type ApRegistration = { label: string; number: string };

/**
 * The stockbroker Rajat Finance is an Authorised Person of. Plain text only: Parasram's
 * charter and grievance pages are deliberately not linked. Add the AP numbers from the
 * exchange registration certificates, and have Parasram's compliance officer confirm the
 * wording, before account opening goes live.
 */
export const AP_DISCLOSURE: {
  brokerName: string | null;
  brokerSebiRegistration: string | null;
  brokerInvestorCharterUrl: string | null;
  brokerGrievanceEmail: string | null;
  apRegistrations: ApRegistration[];
} = {
  brokerName: "Shri Parasram Holdings Pvt. Ltd.",
  // Not shown: Parasram asked for its registration numbers to come off the site.
  brokerSebiRegistration: null,
  brokerInvestorCharterUrl: null,
  brokerGrievanceEmail: null,
  apRegistrations: [
    { label: "AP Reg. No.", number: "AP0130100198434" },
    { label: "MCX AP Reg. No.", number: "MCX/AP/178610" },
  ],
};

/** The broker is named; the AP numbers are shown alongside when added. */
export const apDisclosureReady = AP_DISCLOSURE.brokerName !== null;

/** Regulator resources every investor-facing page may link to; none belongs to a firm. */
export const REGULATOR_LINKS = [
  { label: "SEBI SCORES", href: "https://scores.sebi.gov.in", title: "SEBI Complaint Redressal" },
  { label: "SMART ODR", href: "https://smartodr.in/login", title: "SEBI Online Dispute Resolution" },
  { label: "NSE Investor", href: "https://www.nseindia.com/static/invest/investors-home", title: "NSE investor services" },
  { label: "BSE Investor", href: "https://www.bseindia.com/investor.html", title: "BSE investor services" },
] as const;

/** The standing disclaimer for research and data pages. */
export const RESEARCH_DISCLAIMER =
  `${BRAND.name} is not registered with SEBI as a Research Analyst or Investment Adviser. ` +
  "Data, screens and model output on this site are for information and education only; they are not " +
  "recommendations to buy, sell or hold any security. Investments in securities markets are subject to " +
  "market risks; read all related documents carefully before investing.";
