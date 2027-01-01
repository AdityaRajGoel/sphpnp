import {
  Gauge, TrendingUp, BarChart3, PieChart, Landmark, FileText, Calculator, GitCompare, Calendar, ArrowUpDown,
  Activity, GraduationCap, Radio, Newspaper, Users, Building2, Phone, Mail, Award, ShieldCheck, Search, Flame,
  Briefcase, Gem, Globe, KeyRound, Banknote, Percent, LifeBuoy, LineChart, Star, Wallet, UserPlus,
  BookOpen, History, FolderDown, ReceiptIndianRupee, LayoutGrid,
} from "lucide-react";
import type { LucideIcon } from "lucide-react";

export type SubItem = {
  label: string;
  href: string;
  icon: LucideIcon;
  description: string;
  external?: boolean;
};

/** A titled column inside a dropdown. */
export type MenuGroup = { title: string; items: SubItem[] };

/** The card on the right of a dropdown: one thing worth a click, with a reason. */
export type MenuFeature = {
  eyebrow: string;
  title: string;
  body: string;
  href: string;
  cta: string;
};

export type MegaMenuItem = {
  label: string;
  href?: string;
  /** Green, for the two pages most visitors come for. */
  highlight?: boolean;
  groups?: MenuGroup[];
  feature?: MenuFeature;
};

export const menuLinks = (item: MegaMenuItem): SubItem[] => item.groups?.flatMap((g) => g.items) ?? [];

export const megaMenuItems: MegaMenuItem[] = [
  {
    label: "Services",
    href: "/services",
    groups: [
      {
        title: "Invest in",
        items: [
          { label: "Stocks & F&O", href: "/services", icon: Briefcase, description: "Equity, futures, options and commodities" },
          { label: "IPOs", href: "/ipo", icon: FileText, description: "Upcoming issues, and applying online" },
          { label: "Unlisted Shares", href: "/unlisted-space", icon: Flame, description: "Pre-IPO and unlisted companies" },
          { label: "Mutual Funds", href: "/mutual-funds", icon: PieChart, description: "Compare every fund by category, and invest" },
          { label: "FDs & Bonds", href: "/products", icon: Building2, description: "Fixed deposits, bonds and insurance" },
          { label: "Invest Globally", href: "/global-markets/invest", icon: Globe, description: "US stocks through India INX GIFT City" },
        ],
      },
      {
        title: "Your account",
        items: [
          { label: "Open an Account", href: "/open-account", icon: UserPlus, description: "Trading and demat account enquiry" },
          { label: "Pricing & Charges", href: "/pricing", icon: Percent, description: "Brokerage and account charges" },
          { label: "Depository Services", href: "/depository-services", icon: ShieldCheck, description: "How demat accounts work" },
          { label: "Fund Transfer", href: "/fund-transfer", icon: Banknote, description: "Add money to your trading account" },
          { label: "Forms & Downloads", href: "/downloads", icon: FolderDown, description: "KYC, demat and account forms" },
        ],
      },
    ],
    feature: {
      eyebrow: "Accounts",
      title: "Open an account with us",
      body: "A real office in Panipat and people who pick up the phone, from KYC to your first trade.",
      href: "/open-account",
      cta: "Open account",
    },
  },
  {
    label: "Markets",
    href: "/market-pulse",
    // Four columns of at most eight, and no feature card (Market Pulse leads the
    // first column): one 21-link list made the dropdown taller than the screen.
    groups: [
      {
        title: "Today",
        items: [
          { label: "Market Pulse", href: "/market-pulse", icon: Gauge, description: "Valuations, FII flows and deals" },
          { label: "Daily Record", href: "/daily", icon: Calendar, description: "One trading day on one page, kept by date" },
          { label: "Market Movers", href: "/markets/top-gainers", icon: TrendingUp, description: "Gainers, losers, circuits, 52-week highs" },
          { label: "Most Active & Delivery", href: "/markets/delivery", icon: BarChart3, description: "Top traded stocks and delivery %" },
          { label: "Indices", href: "/indices", icon: LineChart, description: "Nifty and sector index levels, returns, P/E" },
          { label: "GIFT Nifty", href: "/markets/gift-nifty", icon: Globe, description: "Pre-market cue and pre-open prices" },
          { label: "FII & DII Data", href: "/fii-dii-data", icon: Landmark, description: "Daily institutional buying and selling" },
          { label: "Bulk & Block Deals", href: "/bulk-block-deals", icon: Briefcase, description: "Large trades and who made them" },
        ],
      },
      {
        title: "Markets & funds",
        items: [
          { label: "Commodities", href: "/commodities", icon: Gem, description: "MCX prices and ten-year research" },
          { label: "Mandi Prices", href: "/commodities/mandi-prices", icon: Percent, description: "24 crops beside their support price" },
          { label: "Currency Futures", href: "/markets/currency", icon: Landmark, description: "USDINR, EURINR, GBPINR, JPYINR" },
          { label: "Mutual Fund Returns", href: "/mutual-funds", icon: PieChart, description: "Every fund beside its category" },
          { label: "ETFs", href: "/etfs", icon: Briefcase, description: "Price against NAV, premium and discount" },
          { label: "Bonds", href: "/bonds", icon: Building2, description: "Government, state, company and gold bonds" },
          { label: "REITs and InvITs", href: "/reits", icon: Building2, description: "Prices and payouts of listed trusts" },
          { label: "NPS", href: "/nps", icon: Landmark, description: "Pension fund NAVs by tier and asset class" },
        ],
      },
      {
        title: "Research",
        items: [
          { label: "Stock Screener", href: "/screener", icon: Search, description: "Filter stocks by key metrics" },
          { label: "Stock Screens", href: "/screens", icon: Search, description: "Named lists by metric and disclosure" },
          { label: "Themes", href: "/themes", icon: LayoutGrid, description: "Data centres, defence, railways, step by step" },
          { label: "Connections", href: "/connections", icon: Users, description: "Who a company is linked to, step by step" },
          { label: "Directors", href: "/directors", icon: Users, description: "Who sits on which listed boards" },
          { label: "Stock Comparison", href: "/compare", icon: GitCompare, description: "Two stocks side by side" },
          { label: "52 Week Tracker", href: "/52-week-tracker", icon: ArrowUpDown, description: "Near 52-week highs and lows" },
          { label: "F&O Dashboard", href: "/fno", icon: Activity, description: "Option chain and OI analysis" },
        ],
      },
      {
        title: "Calendars & filings",
        items: [
          { label: "Market Calendar", href: "/calendar", icon: Calendar, description: "Results, dividends, IPOs, data and holidays by day" },
          { label: "Results Calendar", href: "/results-calendar", icon: Calendar, description: "Results dates and corporate events" },
          { label: "Before the Results", href: "/before-results", icon: BarChart3, description: "Premium, card spending and assets already out" },
          { label: "Orders & Deals", href: "/orders-and-deals", icon: Briefcase, description: "New orders, acquisitions and plants, as announced" },
          { label: "Economy", href: "/economy", icon: Landmark, description: "Growth, inflation, industry, jobs and RBI rates" },
          { label: "IPO Pipeline", href: "/ipo-pipeline", icon: History, description: "Issues filed with SEBI" },
          { label: "ASM & GSM List", href: "/surveillance", icon: ShieldCheck, description: "Stocks under exchange surveillance, by stage" },
          { label: "Updates", href: "/updates", icon: FileText, description: "Exchange filings and regulator notices" },
        ],
      },
    ],
  },
  {
    label: "Global",
    href: "/global-markets",
    groups: [
      {
        title: "World today",
        items: [
          { label: "Global Markets", href: "/global-markets", icon: Globe, description: "Every market outside India, on one page" },
          { label: "Global Movers", href: "/global-markets/movers", icon: TrendingUp, description: "Rises, falls and most traded worldwide" },
          { label: "World Sectors", href: "/global-markets/sectors", icon: PieChart, description: "Eleven sectors by size, return and P/E" },
          { label: "Global Results Calendar", href: "/global-markets/results", icon: Calendar, description: "Who reports in the next eight weeks" },
          { label: "World Economies", href: "/global-markets/economy", icon: Landmark, description: "Growth, inflation and income, India beside 30" },
          { label: "Compare Countries", href: "/global-markets/compare", icon: GitCompare, description: "Ten years of returns beside the Nifty 50" },
          { label: "Returns by Year", href: "/markets/returns-by-year", icon: BarChart3, description: "Shares, gold, bonds and oil, in rupees" },
        ],
      },
      {
        title: "Research",
        items: [
          { label: "Global Screener", href: "/global-markets/screener", icon: Search, description: "Filter companies in 29 countries" },
          { label: "Compare Companies", href: "/global-markets/compare-companies", icon: BarChart3, description: "Up to four side by side, in rupees" },
          { label: "How Markets Move Together", href: "/global-markets/moves-together", icon: Activity, description: "Shares, gold, oil, currencies and coins, in pairs" },
          { label: "Indian Shares Abroad", href: "/global-markets/indian-shares-abroad", icon: Globe, description: "The price in New York beside the price here" },
          { label: "Largest Companies", href: "/global-markets/lists/largest-companies", icon: Building2, description: "The world's hundred largest by value" },
          { label: "Highest Dividend Yield", href: "/global-markets/lists/highest-dividend-yield", icon: Percent, description: "Among companies over $10 billion" },
          { label: "Large Investors", href: "/global-markets/investors", icon: Briefcase, description: "What Berkshire and 17 others hold" },
          { label: "Invest From India", href: "/global-markets/invest", icon: Banknote, description: "Accounts, charges and the rules" },
        ],
      },
      {
        title: "Countries",
        items: [
          { label: "United States", href: "/global-markets/us", icon: LineChart, description: "S&P 500, Nasdaq and 1,000 companies" },
          { label: "Japan", href: "/global-markets/japan", icon: LineChart, description: "Nikkei 225, Toyota, Sony" },
          { label: "China", href: "/global-markets/china", icon: LineChart, description: "Shanghai and Shenzhen shares" },
          { label: "Hong Kong", href: "/global-markets/hong-kong", icon: LineChart, description: "Hang Seng, Tencent, Alibaba" },
          { label: "United Kingdom", href: "/global-markets/uk", icon: LineChart, description: "FTSE 100, Shell, HSBC" },
          { label: "Germany", href: "/global-markets/germany", icon: LineChart, description: "DAX, SAP, Siemens" },
          { label: "All Countries", href: "/global-markets#markets", icon: LayoutGrid, description: "31 countries and regions" },
        ],
      },
      {
        title: "Other markets",
        items: [
          { label: "Currency Converter", href: "/global-markets/currencies", icon: Landmark, description: "Live rates for 40 currencies" },
          { label: "World Commodities", href: "/global-markets/commodities", icon: Gem, description: "Oil, gold and wheat in dollars and rupees" },
          { label: "Crypto", href: "/global-markets/crypto", icon: Activity, description: "Coin prices in rupees, returns and Indian tax" },
          { label: "US-listed ETFs", href: "/global-markets/etfs", icon: PieChart, description: "S&P 500, Nasdaq, gold and India funds" },
          { label: "US Bonds", href: "/global-markets/bonds", icon: Percent, description: "Treasury yields and the yield curve" },
        ],
      },
    ],
  },
  { label: "IPO", href: "/ipo", highlight: true },
  { label: "Unlisted Space", href: "/unlisted-space", highlight: true },
  {
    label: "Tools",
    href: "/brokerage-calculator",
    groups: [
      {
        title: "Calculators",
        items: [
          { label: "Brokerage Calculator", href: "/brokerage-calculator", icon: Calculator, description: "Charges and net P&L on a trade" },
          { label: "Margin Calculator", href: "/margin-calculator", icon: Wallet, description: "SPAN margin for F&O and MCX" },
          { label: "SIP Calculator", href: "/sip-calculator", icon: TrendingUp, description: "What a monthly SIP can grow to" },
          { label: "Capital Gains Tax", href: "/capital-gains-tax-calculator", icon: ReceiptIndianRupee, description: "Tax on selling shares and equity funds" },
          { label: "Income Tax", href: "/income-tax-calculator", icon: Landmark, description: "Old and new regime, FY 2026-27" },
          { label: "Tax-Saving Investments", href: "/tax-saving-investments", icon: PieChart, description: "ELSS, PPF, NPS compared, and the tax each saves" },
          { label: "Tax-Loss Harvesting", href: "/tax-loss-harvesting-calculator", icon: ReceiptIndianRupee, description: "Tax saved by booking losses this year" },
          { label: "All Calculators", href: "/calculators", icon: LayoutGrid, description: "XIRR, CAGR, SWP, option value and more" },
        ],
      },
      {
        title: "Your lists",
        items: [
          { label: "My Watchlist", href: "/watchlist", icon: Star, description: "Stocks you are following" },
          { label: "My Portfolio", href: "/portfolio", icon: BarChart3, description: "Track your holdings" },
          { label: "Holiday Calendar", href: "/holidays", icon: Calendar, description: "NSE, BSE and MCX holidays" },
        ],
      },
      {
        title: "Apps & files",
        items: [
          { label: "Trading Apps", href: "/apps", icon: Wallet, description: "Apps for your trading account" },
          { label: "Quant Dashboard", href: "https://dashboard.sphpnp.com", icon: LayoutGrid, description: "Advanced personalised dashboard", external: true },
          { label: "Reports & Downloads", href: "/reports", icon: FileText, description: "Bhavcopy, delivery and exchange data" },
        ],
      },
    ],
    feature: {
      eyebrow: "Free tool",
      title: "Stock screener",
      body: "Screen NSE stocks on valuation, growth and quality, with ready-made scans.",
      href: "/screener",
      cta: "Open the screener",
    },
  },
  {
    label: "Learn",
    href: "/learn",
    groups: [
      {
        title: "Learn",
        items: [
          { label: "Learning Center", href: "/learn", icon: BookOpen, description: "Start here if you are new" },
          { label: "Articles & Guides", href: "/learn#articles", icon: GraduationCap, description: "Plain-language explainers" },
          { label: "Help & Docs", href: "/help", icon: LifeBuoy, description: "How to use the site's tools" },
        ],
      },
      {
        title: "Stay informed",
        items: [
          { label: "Market News", href: "/learn#news", icon: Newspaper, description: "Business and market headlines" },
          { label: "Live TV", href: "/learn#live-tv", icon: Radio, description: "Zee Business and CNBC Awaaz" },
        ],
      },
    ],
    feature: {
      eyebrow: "Learn",
      title: "Plain-language guides",
      body: "How markets, IPOs, F&O and taxes work, written for Indian investors.",
      href: "/learn",
      cta: "Start learning",
    },
  },
  {
    label: "About",
    href: "/about",
    groups: [
      {
        title: "Rajat Finance",
        items: [
          { label: "About Us", href: "/about", icon: Award, description: "Who we are and how we work" },
          { label: "Our Team", href: "/team", icon: Users, description: "The people at our Panipat office" },
          { label: "Careers", href: "/careers", icon: Briefcase, description: "Work with us" },
        ],
      },
      {
        title: "Trust & safety",
        items: [
          { label: "Investor Corner", href: "/investor-corner", icon: ShieldCheck, description: "SEBI disclosures and grievances" },
          { label: "Contact Us", href: "/contact#contact-form", icon: Phone, description: "Call, email or message us" },
          { label: "Find the Office", href: "/contact#map", icon: Mail, description: "Office location and hours" },
        ],
      },
    ],
    feature: {
      eyebrow: "Who we are",
      title: "An Authorised Person in Panipat",
      body: "We act for a SEBI-registered stockbroker; its name and our registration are on every page.",
      href: "/about",
      cta: "About us",
    },
  },
  { label: "Contact", href: "/contact" },
];

const pathOf = (href: string) => href.split("#")[0];

// Deep pages that belong to a section without being listed in its menu.
const SECTION_PREFIXES: Record<string, string[]> = {
  IPO: ["/ipo", "/ipo-statistics"],
  Markets: ["/stock/", "/indices", "/sectors/", "/ipo-pipeline", "/markets/", "/commodities", "/fii-dii-data", "/mutual-funds", "/etfs", "/bonds", "/reits", "/nps", "/directors", "/themes", "/daily", "/large-holders", "/credit-ratings", "/insider-trades", "/connections", "/calendar"],
  Global: ["/global-markets"],
  Learn: ["/learn"],
};

/**
 * The top-level item to underline for a path. A direct link wins over a menu
 * that also lists the page (/ipo is "IPO", not "Markets"), then the menu whose
 * links or section prefixes cover the path.
 */
export function activeSection(pathname: string, items: MegaMenuItem[] = megaMenuItems): string | null {
  const direct = items.find((i) => !i.groups && i.href && (pathname === i.href || (SECTION_PREFIXES[i.label] ?? []).some((p) => pathname === p || pathname.startsWith(`${p}/`))));
  if (direct) return direct.label;
  const menus = items.filter((i) => i.groups);
  // A section's own pages belong to it even where another menu links to one, as Services does to investing abroad.
  const owner = menus.find((i) => (SECTION_PREFIXES[i.label] ?? []).some((p) => pathname.startsWith(p)))
    ?? menus.find((i) => (i.href && pathname === i.href) || menuLinks(i).some((l) => !l.external && pathOf(l.href) === pathname));
  return owner?.label ?? null;
}
