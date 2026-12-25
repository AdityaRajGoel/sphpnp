/**
 * What each unlisted company is called in the news, its own website and its Wikipedia article,
 * checked by hand on 24 Dec 2026 against the live pages. Price lists use legal names
 * ("ANI Technologies", "Oravel Stays") that no newspaper prints and Wikidata's search often
 * cannot find, which left 72 of 95 company pages without any open-web facts.
 *
 * A website is listed only when the page itself names the company. A company missing here still
 * works: its name without the legal suffix is searched instead (seedFor).
 */
import type { StoryRules } from "./unlisted-news.ts";
import { wikidataSearchNames } from "./unlisted-web.ts";

export interface CompanySeed extends StoryRules {
  website?: string;
  /** English Wikipedia article title. */
  wikipedia?: string;
}

export const UNLISTED_SEEDS: Readonly<Record<string, CompanySeed>> = {
  "63sats-cybertech": { names: ["63SATS", "63 SATS"] },
  "a-v-thomas-co": { names: ["AV Thomas", "A V Thomas", "A.V. Thomas", "AVT Group"], website: "https://www.avtgroup.in/" },
  "abans-investment-managers": { names: ["Abans Investment Managers"], website: "https://abansim.com/" },
  "adtech-systems": { names: ["Adtech Systems"], website: "https://adtechindia.com/" },
  "aegeus-technologies": { names: ["Aegeus Technologies"], website: "https://aegeustechnologies.com/" },
  "airlife-gases": { names: ["Airlife Gases"], website: "https://airlifegases.com/" },
  "airtel-payments-bank": { names: ["Airtel Payments Bank"], website: "https://www.airtelpayments.bank.in/", wikipedia: "Airtel Payments Bank" },
  "aitmc-ventures": { names: ["AITMC Ventures", "AITMC", "AVPL International"] },
  "amol-minechem": { names: ["Amol Minechem", "Amol Dicalite"], website: "https://www.amolminechem.com/" },
  "amrut-dredging-and-shipping": { names: ["Amrut Dredging"], website: "https://amrutdredging.in/" },
  "anglo-french-drugs-industries": { names: ["Anglo-French Drugs", "Anglo French Drugs", "AFDIL"], website: "https://www.afdil.com/" },
  "ani-technologies": { names: ["Ola Cabs", "Ola Consumer", "ANI Technologies"], website: "https://www.olacabs.com/", wikipedia: "Ola Consumer" },
  "apollo-green-energy": { names: ["Apollo Green Energy"] },
  "aricent-technologies": { names: ["Aricent"], wikipedia: "Aricent" },
  "arohan-financial-services": { names: ["Arohan Financial"], website: "https://www.arohan.in/" },
  "ask-investment-managers": { names: ["ASK Investment Managers", "ASK Asset & Wealth", "ASK Private Wealth"], website: "https://www.askfinancials.com/" },
  "axles-india": { names: ["Axles India"], titles: ["TSF Group"], website: "https://axlesindia.com/" },
  "bharatpe": { names: ["BharatPe"], website: "https://bharatpe.com/", wikipedia: "BharatPe" },
  "bigbasket": { names: ["BigBasket"], website: "https://www.bigbasket.com/", wikipedia: "BigBasket", businessOnly: true },
  "bira91": { names: ["Bira 91", "Bira91", "B9 Beverages"], wikipedia: "Bira 91" },
  "blinkit": { names: ["Blinkit"], website: "https://blinkit.com/", wikipedia: "Blinkit", businessOnly: true },
  "blu-smart-mobility": { names: ["BluSmart", "Blu-Smart"], wikipedia: "BluSmart" },
  "boat": { names: ["Imagine Marketing", "boAt Lifestyle", "boAt IPO"], website: "https://www.boat-lifestyle.com/" },
  "bookmyshow": { names: ["BookMyShow"], website: "https://in.bookmyshow.com/", businessOnly: true },
  "bootes-impex-tech": { names: ["Bootes Impex"], titles: ["BOOTES"], website: "https://bootes.in/" },
  "capgemini-technology-services-india": { names: ["Capgemini India", "Capgemini Technology Services"], website: "https://www.capgemini.com/in-en/" },
  "car-dekho": { names: ["CarDekho", "Girnar Software"], website: "https://www.cardekho.com/", businessOnly: true },
  "care-health-insurance": { names: ["Care Health Insurance"], website: "https://www.careinsurance.com/" },
  "carrier-airconditioning-refrigeration": { names: ["Carrier India", "Carrier Airconditioning"], website: "https://www.carrier.com/commercial/en/in/" },
  "chennai-super-kings-cricket": { names: ["Chennai Super Kings Cricket", "CSK Cricket", "Chennai Super Kings"], website: "https://www.chennaisuperkings.com/", wikipedia: "Chennai Super Kings", require: /\b(?:revenue|profit|valuation|valued|stake|sponsor\w*|brand value|ceo|shareholders?|unlisted|india cements|franchise value|academy)\b/i },
  "cleartrip-online": { names: ["Cleartrip"], website: "https://www.cleartrip.com/", wikipedia: "Cleartrip", businessOnly: true },
  "cochin-international-airport": { names: ["Cochin International Airport", "CIAL"], website: "https://www.cial.aero/", wikipedia: "Cochin International Airport" },
  "cremica-agro-foods": { names: ["Cremica Agro"], website: "https://cremicaagro.com/" },
  "cremica-foods-industries": { names: ["Cremica Food", "Cremica"], website: "https://www.cremica.com/" },
  "cultfit-healthcare": { names: ["Cultfit", "Cult.fit", "Curefit", "Cure.fit"], website: "https://www.cult.fit/", wikipedia: "Cult.fit" },
  "dalmia-bharat-refractories": { names: ["Dalmia Bharat Refractories", "DalmiaOCL"], website: "https://www.dalmiaocl.com/" },
  "elofic-industries": { names: ["Elofic"], website: "https://www.elofic.com/" },
  "empire-spices-and-foods": { names: ["Empire Spices", "Ram Bandhu", "RamBandhu"], website: "https://www.rambandhu.com/" },
  "esds-software-solutions": { names: ["ESDS"], website: "https://www.esds.co.in/" },
  "esl-steel": { names: ["ESL Steel"], website: "https://www.eslsteel.com/" },
  "evergreen-recyclekaro": { names: ["Recyclekaro"], website: "https://www.recyclekaro.com/" },
  "fino-paytech": { names: ["Fino Paytech"], website: "https://www.finopaytech.com/" },
  "flipkart-india": { names: ["Flipkart"], website: "https://www.flipkart.com/", wikipedia: "Flipkart", businessOnly: true },
  "frick-india": { names: ["Frick India"], website: "https://frickweb.com/" },
  "garuda-aerospace": { names: ["Garuda Aerospace"], website: "https://www.garudaaerospace.com/" },
  "gfcl-ev-products": { names: ["GFCL EV"], website: "https://gfclev.co.in/" },
  "gh2-solar": { names: ["GH2 Solar"], website: "https://www.gh2solar.com/" },
  "greenzo-energy-india": { names: ["Greenzo Energy"], website: "https://greenzoenergyindia.com/" },
  "hdfc-securities": { names: ["HDFC Securities"], website: "https://www.hdfcsec.com/", businessOnly: true, subjectOnly: true },
  "hero-fincorp": { names: ["Hero FinCorp"], website: "https://www.herofincorp.com/", wikipedia: "Hero FinCorp" },
  "hinduja-leyland-finance": { names: ["Hinduja Leyland Finance"], website: "https://www.hindujaleylandfinance.com/" },
  "hindustan-power-exchange": { names: ["Hindustan Power Exchange"], website: "https://www.hpxindia.com/" },
  "indian-potash": { names: ["Indian Potash"], website: "https://indianpotash.org/", wikipedia: "Indian Potash Limited" },
  "indofil-industries": { names: ["Indofil"], website: "https://www.indofil.com/" },
  "inox-leasing-finance": { names: ["Inox Leasing"] },
  "kannur-international-airport": { names: ["Kannur International Airport", "Kannur airport"], website: "https://www.kannurairport.aero/", wikipedia: "Kannur International Airport" },
  "kineco": { names: ["Kineco"], website: "https://www.kinecogroup.com/" },
  "lava-international": { names: ["Lava International", "Lava Mobiles"], wikipedia: "Lava International" },
  "maharashtra-knowledge": { names: ["MKCL", "Maharashtra Knowledge Corporation"], website: "https://www.mkcl.org/", wikipedia: "Maharashtra Knowledge Corporation" },
  "matrix-gas-and-renewables": { names: ["Matrix Gas"], exclude: /ash grove/i },
  "maverick-simulation-solutions": { names: ["Maverick Simulation"], website: "https://mavericksimulation.com/" },
  "merino-industries": { names: ["Merino Industries", "Merino Laminates", "Merino Group"], titles: ["Merino"] },
  "metropolitan-exchange": { names: ["Metropolitan Stock Exchange", "MSEI"] },
  "mohan-meakin": { names: ["Mohan Meakin"], website: "https://www.mohanmeakin.com/", wikipedia: "Mohan Meakin" },
  "motilal-oswal-home-finance": { names: ["Motilal Oswal Home Finance"], website: "https://motilaloswalhf.com/" },
  "national-commodity-derivatives-exchange": { names: ["NCDEX"], website: "https://www.ncdex.com/", wikipedia: "National Commodity and Derivatives Exchange", subjectOnly: true },
  "national-e-repository": { names: ["National E-Repository", "NeRL"], website: "https://www.nerlindia.com/" },
  "nayara-energy": { names: ["Nayara Energy", "Nayara"], website: "https://www.nayaraenergy.com/", wikipedia: "Nayara Energy" },
  "ncl-buildtek": { names: ["NCL Buildtek"], website: "https://nclbuildtek.com/" },
  "nse-india": { names: ["National Stock Exchange", "NSE IPO"], website: "https://www.nseindia.com/", businessOnly: true, subjectOnly: true },
  "onix-renewable": { names: ["Onix Renewable"], website: "https://www.onixrenewable.com/" },
  "oravel-stays": { names: ["OYO", "Oravel Stays"], website: "https://www.oyorooms.com/", wikipedia: "Oyo Rooms" },
  "orbis-financial": { names: ["Orbis Financial"], website: "https://orbisfinancial.in/" },
  "parag-parikh-financial-advisory-services": { names: ["PPFAS", "Parag Parikh Financial"], website: "https://www.ppfas.com/" },
  "paymate-india": { names: ["PayMate"], website: "https://paymate.in/" },
  "pharmeasy": { names: ["PharmEasy", "API Holdings"], website: "https://pharmeasy.in/", wikipedia: "PharmEasy" },
  "philips-india": { names: ["Philips India"], website: "https://www.philips.co.in/", exclude: /godfrey/i },
  "pl-capital-market": { names: ["PL Capital", "Prabhudas Lilladher"], website: "https://www.plindia.com/", businessOnly: true, subjectOnly: true },
  "polymatech-electronics": { names: ["Polymatech"], website: "https://polymatechworld.com/" },
  "power-exchange-india": { names: ["Power Exchange India", "PXIL"], website: "https://www.powerexindia.in/" },
  "roots-multiclean": { names: ["Roots Multiclean"], titles: ["Roots Group"], website: "https://www.rootsmulticlean.com/" },
  "rrp-s4e-innovation": { names: ["RRP S4E"] },
  "sbi-fund-management": { names: ["SBI Funds Management"], website: "https://www.sbimf.com/", wikipedia: "SBI Mutual Fund" },
  "sbi-general-insurance": { names: ["SBI General Insurance"], website: "https://www.sbigeneral.in/", wikipedia: "SBI General Insurance" },
  "spray-engineering-devices": { names: ["Spray Engineering Devices"], website: "https://www.sprayengineering.com/" },
  "sterlite-electric": { names: ["Sterlite Electric"], website: "https://www.sterliteelectric.com/" },
  "sterlite-grid-5": { names: ["Resonia", "Sterlite Grid 5"], website: "https://www.resonia.com/" },
  "veeda-clinical-research": { names: ["Veeda Clinical", "Veeda Lifesciences"], website: "https://www.veedalifesciences.com/" },
  "vivriti-capital": { names: ["Vivriti Capital", "Vivriti"], website: "https://www.vivriticapital.com/" },
  "zepto": { names: ["Zepto"], website: "https://www.zepto.com/", wikipedia: "Zepto (company)", businessOnly: true },
};

/** The hand-checked entry, else the listed name without its legal suffix. */
export function seedFor(slug: string, companyName: string): CompanySeed {
  return UNLISTED_SEEDS[slug] ?? { names: wikidataSearchNames(companyName).slice(0, 1) };
}
