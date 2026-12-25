/**
 * Which line of business each unlisted company is in, and the listed companies in the same one.
 * Checked by hand against what each company says it does (Dec 2026): the two price feeds carry a
 * sector for only a third of the companies, too broad to compare by ("Financial Services" covers
 * a stock exchange and a lender). A company nobody listed resembles is left out, not forced in.
 */
export type UnlistedBusiness = {
  /** Reads after "Listed companies in". */
  label: string;
  listed: readonly string[];
  /** Page slugs (companyKey). */
  unlisted: readonly string[];
};

export const UNLISTED_BUSINESSES: readonly UnlistedBusiness[] = [
  { label: "asset management", listed: ["HDFCAMC", "ICICIAMC", "SBIFUNDS", "NAM-INDIA", "ABSLAMC", "UTIAMC"], unlisted: ["abans-investment-managers", "ask-investment-managers", "parag-parikh-financial-advisory-services", "sbi-fund-management"] },
  { label: "stock broking", listed: ["GROWW", "ANGELONE", "MOTILALOFS", "NUVAMA", "IIFLCAPS", "GEOJITFSL", "SMCGLOBAL", "5PAISA"], unlisted: ["hdfc-securities", "pl-capital-market"] },
  { label: "exchanges and depositories", listed: ["BSE", "MCX", "CDSL"], unlisted: ["nse-india", "metropolitan-exchange", "national-commodity-derivatives-exchange", "national-e-repository"] },
  { label: "power exchanges and trading", listed: ["IEX", "PTC"], unlisted: ["hindustan-power-exchange", "power-exchange-india"] },
  { label: "custody and fund services", listed: ["CAMS", "KFINTECH", "CDSL"], unlisted: ["orbis-financial"] },
  { label: "vehicle and business lending", listed: ["BAJFINANCE", "SHRIRAMFIN", "CHOLAFIN", "TATACAP", "SUNDARMFIN", "HDBFS", "M&MFIN"], unlisted: ["hero-fincorp", "hinduja-leyland-finance", "vivriti-capital", "incred-holdings"] },
  { label: "microfinance", listed: ["CREDITACC", "FUSION", "SATIN", "MUTHOOTMF", "SPANDANA"], unlisted: ["arohan-financial-services"] },
  { label: "affordable housing finance", listed: ["AADHARHFC", "AAVAS", "HOMEFIRST", "APTUS", "INDIASHLTR"], unlisted: ["motilal-oswal-home-finance"] },
  { label: "payments and fintech", listed: ["PAYTM", "PINELABS", "CCAVENUE", "MOBIKWIK", "FINOPB", "ZAGGLE"], unlisted: ["airtel-payments-bank", "bharatpe", "fino-paytech", "paymate-india"] },
  { label: "health and general insurance", listed: ["ICICIGI", "NIACL", "STARHEALTH", "GODIGIT", "NIVABUPA"], unlisted: ["care-health-insurance", "sbi-general-insurance"] },
  { label: "investment holding", listed: ["BAJAJHLDNG", "TATAINVEST", "MAHSCOOTER", "PILANIINVS", "BFINVEST", "NSIL"], unlisted: ["inox-leasing-finance", "pnb-finance-and-industries"] },
  { label: "quick commerce and online retail", listed: ["ETERNAL", "SWIGGY", "MEESHO", "NYKAA", "FIRSTCRY", "DMART"], unlisted: ["bigbasket", "blinkit", "flipkart-india", "zepto"] },
  { label: "online travel", listed: ["TBOTEK", "IXIGO", "YATRA", "EASEMYTRIP"], unlisted: ["cleartrip-online"] },
  { label: "online classifieds", listed: ["NAUKRI", "INDIAMART", "CARTRADE", "JUSTDIAL", "MATRIMONY"], unlisted: ["car-dekho"] },
  { label: "cinemas and live entertainment", listed: ["PVRINOX", "WONDERLA", "IMAGICAA"], unlisted: ["bookmyshow"] },
  { label: "cabs and passenger transport", listed: ["ECOSMOBLTY", "WTICAB"], unlisted: ["ani-technologies", "blu-smart-mobility"] },
  { label: "hotels", listed: ["INDHOTEL", "ITCHOTELS", "EIHOTEL", "CHALET", "LEMONTREE", "PRISMOYO"], unlisted: ["oravel-stays"] },
  { label: "IT services", listed: ["TCS", "INFY", "HCLTECH", "WIPRO", "TECHM", "LTM", "PERSISTENT", "COFORGE"], unlisted: ["capgemini-technology-services-india"] },
  { label: "engineering and R&D services", listed: ["LTTS", "TATAELXSI", "KPITTECH", "TATATECH", "CYIENT"], unlisted: ["aricent-technologies"] },
  { label: "cybersecurity", listed: ["QUICKHEAL", "TAC"], unlisted: ["63sats-cybertech"] },
  { label: "data centres and cloud", listed: ["E2E", "ESDS", "ORIENTTECH", "BBOX", "NETWEB"], unlisted: ["esds-software-solutions"] },
  { label: "chips and electronics making", listed: ["CGPOWER", "KAYNES", "SYRMA", "MOSCHIP", "CYIENTDLM"], unlisted: ["polymatech-electronics"] },
  { label: "consumer electronics", listed: ["DIXON", "PGEL", "AMBER", "CELLECOR"], unlisted: ["boat", "lava-international"] },
  { label: "security and surveillance systems", listed: ["CPPLUS", "SIS"], unlisted: ["adtech-systems"] },
  { label: "education and training", listed: ["PWL", "NIITMTS", "NIITLTD", "APTECHT", "VERANDA", "CLEDUCATE"], unlisted: ["maharashtra-knowledge"] },
  { label: "drones", listed: ["IDEAFORGE", "ZENTEC"], unlisted: ["aitmc-ventures", "garuda-aerospace"] },
  { label: "defence electronics and optics", listed: ["BEL", "DATAPATTNS", "PARAS", "ZENTEC", "TONBO", "ASTRAMICRO"], unlisted: ["rrp-s4e-innovation"] },
  { label: "aerospace and precision components", listed: ["PTCIL", "AZAD", "MTARTECH", "DYNAMATECH", "UNIMECH"], unlisted: ["kineco"] },
  { label: "solar and renewable projects", listed: ["WAAREEENER", "WAAREERTL", "SWSOLAR", "KPIGREEN", "INOXGREEN", "ORIANA"], unlisted: ["aegeus-technologies", "apollo-green-energy", "gh2-solar", "onix-renewable"] },
  { label: "industrial gases and hydrogen equipment", listed: ["LINDEINDIA", "INOXINDIA", "ELLEN", "STALLION"], unlisted: ["airlife-gases", "greenzo-energy-india"] },
  { label: "natural gas supply", listed: ["GAIL", "PETRONET", "ATGL", "IGL", "MGL"], unlisted: ["matrix-gas-and-renewables"] },
  { label: "oil refining", listed: ["RELIANCE", "IOC", "BPCL", "HINDPETRO", "MRPL", "CHENNPETRO"], unlisted: ["nayara-energy"] },
  { label: "power transmission", listed: ["POWERGRID", "ADANIENSOL", "KEC", "KPIL", "APARINDS", "TRANSRAILL"], unlisted: ["sterlite-electric", "sterlite-grid-5"] },
  { label: "battery and fluorine chemicals", listed: ["FLUOROCHEM", "HSCL", "NEOGEN", "SRF"], unlisted: ["gfcl-ev-products"] },
  { label: "battery and e-waste recycling", listed: ["GRAVITA", "JAINREC", "POCL", "NAMOEWASTE"], unlisted: ["evergreen-recyclekaro"] },
  { label: "industrial minerals", listed: ["GMDCLTD", "ASHAPURMIN", "20MICRONS"], unlisted: ["amol-minechem"] },
  { label: "refractories", listed: ["RHIM", "VESUVIUS", "IFGLEXPOR"], unlisted: ["dalmia-bharat-refractories"] },
  { label: "steel", listed: ["JSWSTEEL", "TATASTEEL", "JINDALSTEL", "SAIL"], unlisted: ["esl-steel"] },
  { label: "fertilisers", listed: ["COROMANDEL", "CHAMBLFERT", "FACT", "PARADEEP", "RCF", "GSFC", "NFL"], unlisted: ["indian-potash"] },
  { label: "crop protection", listed: ["PIIND", "UPL", "BAYERCROP", "SUMICHEM", "RALLIS", "DHANUKA"], unlisted: ["indofil-industries"] },
  { label: "axles and forged auto parts", listed: ["BHARATFORG", "RKFORGE", "AUTOAXLES", "GNA", "WHEELS"], unlisted: ["axles-india"] },
  { label: "lubricants and filters", listed: ["CASTROLIND", "GULFOILLUB", "VEEDOL"], unlisted: ["elofic-industries"] },
  { label: "air conditioning and refrigeration", listed: ["VOLTAS", "BLUESTARCO", "AMBER", "BOSCH-HCIL", "KRN"], unlisted: ["carrier-airconditioning-refrigeration", "frick-india"] },
  { label: "process plant and sugar machinery", listed: ["THERMAX", "PRAJIND", "ISGEC"], unlisted: ["spray-engineering-devices"] },
  { label: "laminates and panels", listed: ["CENTURYPLY", "GREENLAM", "GREENPANEL", "RUSHIL"], unlisted: ["merino-industries"] },
  { label: "building materials", listed: ["BIRLANU", "NCLIND", "RAMCOIND", "VISAKAIND", "EVERESTIND"], unlisted: ["ncl-buildtek"] },
  { label: "building construction", listed: ["AHLUCONT", "PSPPROJECT", "CAPACITE"], unlisted: ["bootes-impex-tech"] },
  { label: "water supply projects", listed: ["WABAG", "VPRPL", "EMSLIMITED", "DENTA"], unlisted: ["delta-galaxy"] },
  { label: "airports", listed: ["GMRAIRPORT", "ADANIENT"], unlisted: ["cochin-international-airport", "kannur-international-airport"] },
  { label: "dredging and port services", listed: ["DREDGECORP", "KMEW"], unlisted: ["amrut-dredging-and-shipping"] },
  { label: "beer and spirits", listed: ["UNITDSPR", "UBL", "RADICO", "ABDL", "TI", "PICCADIL", "SDBL"], unlisted: ["bira91", "mohan-meakin"] },
  { label: "packaged foods and spices", listed: ["NESTLEIND", "BRITANNIA", "TATACONSUM", "BIKAJI", "ORKLAINDIA", "BECTORFOOD"], unlisted: ["cremica-agro-foods", "cremica-foods-industries", "empire-spices-and-foods"] },
  { label: "tea and plantations", listed: ["TATACONSUM", "CCL", "AVTNPL", "HARRMALAYA", "JAYSREETEA", "MCLEODRUSS"], unlisted: ["a-v-thomas-co"] },
  { label: "medicines", listed: ["ABBOTINDIA", "ALKEM", "SANOFI", "ERIS", "INDOCO"], unlisted: ["anglo-french-drugs-industries", "pharmed"] },
  { label: "pharmacies and diagnostics", listed: ["APOLLOHOSP", "LALPATHLAB", "MEDPLUS", "METROPOLIS", "THYROCARE", "ENTERO"], unlisted: ["pharmeasy"] },
  { label: "contract research", listed: ["SYNGENE", "VIMTALABS", "SAILIFE"], unlisted: ["veeda-clinical-research"] },
];

export type BusinessMatch = { label: string; listed: readonly string[]; unlisted: readonly string[] };

/** The company's line of business and who else is in it; `listedAs` is its own symbol once it has listed. */
export function businessOf(slug: string, listedAs: string | null = null): BusinessMatch | null {
  const found = UNLISTED_BUSINESSES.find((b) => b.unlisted.includes(slug));
  if (!found) return null;
  return {
    label: found.label,
    listed: found.listed.filter((s) => s !== listedAs),
    unlisted: found.unlisted.filter((s) => s !== slug),
  };
}
