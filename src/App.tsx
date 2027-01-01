import { Toaster } from "@/components/ui/toaster";
import { Toaster as Sonner } from "@/components/ui/sonner";
import { TooltipProvider } from "@/components/ui/tooltip";
import { QueryClient, QueryClientProvider, dehydrate, hydrate, type DehydratedState } from "@tanstack/react-query";
import { BrowserRouter, Routes, Route, Navigate } from "react-router-dom";
import { HelmetProvider } from "react-helmet-async";
import { LiveMarketProvider } from "@/hooks/useLiveMarket";
import { lazy, Suspense } from "react";
import type { ReactNode } from "react";
import { usePageTracking } from "@/hooks/usePageTracking";
import { AuthProvider } from "@/contexts/AuthContext";
import { LanguageProvider } from "@/i18n/LanguageContext";
import { isPrerender, pickDehydrated, readPrerenderedState } from "@/lib/prerender";
import { MotionPreferenceProvider, useMotionPreference } from "@/contexts/MotionPreferenceContext";
import SmoothScroll from "@/components/SmoothScroll";
import { toMotionConfigValue } from "@/lib/motion-preference";
import { AnimatePresence, motion, MotionConfig } from "motion/react";

import useScrollToHash, { applyNavigationScroll, scrollMemoryKey } from "@/hooks/useScrollToHash";
import SiteSearch from "@/components/search/SiteSearch";
import { useLocation, useNavigationType } from "react-router-dom";
import SmartPopup from "@/components/SmartPopup";
import { ErrorBoundary } from "@/components/ErrorBoundary";
import CookieConsent from "@/components/CookieConsent";
import MobileTabBar from "@/components/mobile/MobileTabBar";
import AskAI from "@/components/assistant/AskAI";

const PageTracker = () => { usePageTracking(); return null; };
const ScrollToHash = () => { useScrollToHash(); return null; };

// Eagerly load the home page for fastest FCP
import Index from "./pages/Index";
import NotFound from "./pages/NotFound";
import { EASE_OUT } from "@/lib/motion";
import { BOND_SECTIONS } from "@/lib/bond-sections";

// Lazy load all other pages
const AboutPage = lazy(() => import("./pages/AboutPage"));
const ServicesPage = lazy(() => import("./pages/ServicesPage"));
const AppsPage = lazy(() => import("./pages/AppsPage"));
const UnlistedSpacePage = lazy(() => import("./pages/UnlistedSpacePage"));
const UnlistedCompanyPage = lazy(() => import("./pages/UnlistedCompanyPage"));
const TeamPage = lazy(() => import("./pages/TeamPage"));
const ContactPage = lazy(() => import("./pages/ContactPage"));
const AdminPage = lazy(() => import("./pages/AdminPage"));
const OpenAccountPage = lazy(() => import("./pages/OpenAccountPage"));
const PricingPage = lazy(() => import("./pages/PricingPage"));
const StockScreenerPage = lazy(() => import("./pages/StockScreenerPage"));
const HolidayCalendarPage = lazy(() => import("./pages/HolidayCalendarPage"));
const Week52TrackerPage = lazy(() => import("./pages/Week52TrackerPage"));
const MarketPulsePage = lazy(() => import("./pages/MarketPulsePage"));
const FnODashboardPage = lazy(() => import("./pages/FnODashboardPage"));
const AuthPage = lazy(() => import("./pages/AuthPage"));
const ResetPasswordPage = lazy(() => import("./pages/ResetPasswordPage"));
const MarginCalculatorPage = lazy(() => import("./pages/MarginCalculatorPage"));
const BrokerageCalculatorPage = lazy(() => import("./pages/BrokerageCalculatorPage"));
const StockComparisonPage = lazy(() => import("./pages/StockComparisonPage"));
const LearningCenterPage = lazy(() => import("./pages/LearningCenterPage"));
const BannerManagerPage = lazy(() => import("./pages/BannerManagerPage"));
const ProductsPage = lazy(() => import("./pages/ProductsPage"));
const DepositoryServicesPage = lazy(() => import("./pages/DepositoryServicesPage"));
const FundTransferPage = lazy(() => import("./pages/FundTransferPage"));
const DownloadsPage = lazy(() => import("./pages/DownloadsPage"));
const CareersPage = lazy(() => import("./pages/CareersPage"));
const PrivacyPolicyPage = lazy(() => import("./pages/PrivacyPolicyPage"));
const CookiePolicyPage = lazy(() => import("./pages/CookiePolicyPage"));
const TermsOfUsePage = lazy(() => import("./pages/TermsOfUsePage"));
const DisclaimerPage = lazy(() => import("./pages/DisclaimerPage"));
const InvestorCornerPage = lazy(() => import("./pages/InvestorCornerPage"));
const ReportsPage = lazy(() => import("./pages/ReportsPage"));
const ArticlePage = lazy(() => import("./pages/ArticlePage"));
const GlossaryPage = lazy(() => import("./pages/GlossaryPage"));
const SIPCalculatorPage = lazy(() => import("./pages/SIPCalculatorPage"));
const CalculatorsHubPage = lazy(() => import("./pages/calculators/CalculatorsHubPage"));
const LumpsumCalculatorPage = lazy(() => import("./pages/calculators/LumpsumCalculatorPage"));
const StepUpSipCalculatorPage = lazy(() => import("./pages/calculators/StepUpSipCalculatorPage"));
const MarketActivityPage = lazy(() => import("./pages/MarketActivityPage"));
const IndustriesPage = lazy(() => import("./pages/IndustriesPage"));
const ReturnsByYearPage = lazy(() => import("./pages/ReturnsByYearPage"));
const PastValueCalculatorPage = lazy(() => import("./pages/PastValueCalculatorPage"));
const SwpCalculatorPage = lazy(() => import("./pages/calculators/SwpCalculatorPage"));
const CagrCalculatorPage = lazy(() => import("./pages/calculators/CagrCalculatorPage"));
const XirrCalculatorPage = lazy(() => import("./pages/calculators/XirrCalculatorPage"));
const StockAverageCalculatorPage = lazy(() => import("./pages/calculators/StockAverageCalculatorPage"));
const CapitalGainsTaxCalculatorPage = lazy(() => import("./pages/calculators/CapitalGainsTaxCalculatorPage"));
const OptionValueCalculatorPage = lazy(() => import("./pages/calculators/OptionValueCalculatorPage"));
const IncomeTaxCalculatorPage = lazy(() => import("./pages/calculators/IncomeTaxCalculatorPage"));
const TaxLossHarvestingCalculatorPage = lazy(() => import("./pages/calculators/TaxLossHarvestingCalculatorPage"));
const TaxSavingInvestmentsPage = lazy(() => import("./pages/calculators/TaxSavingInvestmentsPage"));
const StockPage = lazy(() => import("./pages/StockPage"));
const IpoPage = lazy(() => import("./pages/IpoPage"));
const IpoDetailPage = lazy(() => import("./pages/IpoDetailPage"));
const IpoStatisticsPage = lazy(() => import("./pages/IpoStatisticsPage"));
const IpoPipelinePage = lazy(() => import("./pages/IpoPipelinePage"));
const MarketListPage = lazy(() => import("./pages/MarketListPage"));
const MarketListsHubPage = lazy(() => import("./pages/MarketListsHubPage"));
const MarketMoversPage = lazy(() => import("./pages/MarketMoversPage"));
const GiftNiftyPage = lazy(() => import("./pages/GiftNiftyPage"));
const CommoditiesPage = lazy(() => import("./pages/CommoditiesPage"));
const FiiDiiPage = lazy(() => import("./pages/FiiDiiPage"));
const BulkBlockDealsPage = lazy(() => import("./pages/BulkBlockDealsPage"));
const InvestorDealsPage = lazy(() => import("./pages/InvestorDealsPage"));
const InvestorDealsIndexPage = lazy(() => import("./pages/InvestorDealsIndexPage"));
const EconomyPage = lazy(() => import("./pages/EconomyPage"));
const EconomyRatesPage = lazy(() => import("./pages/EconomyRatesPage"));
const RegulatoryUpdatesPage = lazy(() => import("./pages/RegulatoryUpdatesPage"));
const UpdatesPage = lazy(() => import("./pages/UpdatesPage"));
const SurveillancePage = lazy(() => import("./pages/SurveillancePage"));
const EconomyCalendarPage = lazy(() => import("./pages/EconomyCalendarPage"));
const ScreensPage = lazy(() => import("./pages/ScreensPage"));
const ResultsCalendarPage = lazy(() => import("./pages/ResultsCalendarPage"));
const BeforeResultsPage = lazy(() => import("./pages/BeforeResultsPage"));
const EtfsPage = lazy(() => import("./pages/EtfsPage"));
const EtfPage = lazy(() => import("./pages/EtfPage"));
const DirectorsPage = lazy(() => import("./pages/DirectorsPage"));
const DirectorPage = lazy(() => import("./pages/DirectorPage"));
const OrdersDealsPage = lazy(() => import("./pages/OrdersDealsPage"));
const DailyPage = lazy(() => import("./pages/DailyPage"));
const ConnectionsPage = lazy(() => import("./pages/ConnectionsPage"));
const LargeHoldersPage = lazy(() => import("./pages/LargeHoldersPage"));
const InsiderTradesPage = lazy(() => import("./pages/InsiderTradesPage"));
const CreditRatingsPage = lazy(() => import("./pages/CreditRatingsPage"));
const MarketCalendarPage = lazy(() => import("./pages/MarketCalendarPage"));
const MovesTogetherPage = lazy(() => import("./pages/world/MovesTogetherPage"));
const SharesAbroadPage = lazy(() => import("./pages/world/SharesAbroadPage"));
const ThemesPage = lazy(() => import("./pages/ThemesPage"));
const ThemePage = lazy(() => import("./pages/ThemePage"));
const TrustsPage = lazy(() => import("./pages/TrustsPage"));
const TrustPage = lazy(() => import("./pages/TrustPage"));
const NpsSchemePage = lazy(() => import("./pages/NpsSchemePage"));
const BondsPage = lazy(() => import("./pages/BondsPage"));
const BondListPage = lazy(() => import("./pages/BondListPage"));
const GoldBondsPage = lazy(() => import("./pages/GoldBondsPage"));
const CurrencyDerivativesPage = lazy(() => import("./pages/CurrencyDerivativesPage"));
const FoVolatilityPage = lazy(() => import("./pages/FoVolatilityPage"));
const DeliveryPage = lazy(() => import("./pages/DeliveryPage"));
const BorrowingPage = lazy(() => import("./pages/BorrowingPage"));
const UsDrugsPage = lazy(() => import("./pages/UsDrugsPage"));
const GlobalMarketsPage = lazy(() => import("./pages/GlobalMarketsPage"));
const MarketPage = lazy(() => import("./pages/MarketPage"));
const MarketComparePage = lazy(() => import("./pages/MarketComparePage"));
const InstrumentPage = lazy(() => import("./pages/InstrumentPage"));
const WorldScreenerPage = lazy(() => import("./pages/world/WorldScreenerPage"));
const WorldMoversPage = lazy(() => import("./pages/world/WorldMoversPage"));
const WorldSectorsPage = lazy(() => import("./pages/world/WorldSectorsPage"));
const WorldSectorPage = lazy(() => import("./pages/world/WorldSectorPage"));
const WorldResultsPage = lazy(() => import("./pages/world/WorldResultsPage"));
const WorldListPage = lazy(() => import("./pages/world/WorldListPage"));
const WorldInvestPage = lazy(() => import("./pages/world/WorldInvestPage"));
const CompareCompaniesPage = lazy(() => import("./pages/world/CompareCompaniesPage"));
const MarketEconomyPage = lazy(() => import("./pages/world/MarketEconomyPage"));
const OilSupplyPage = lazy(() => import("./pages/world/OilSupplyPage"));
const FarmSupplyPage = lazy(() => import("./pages/world/FarmSupplyPage"));
const MiningPage = lazy(() => import("./pages/world/MiningPage"));
const PositionsPage = lazy(() => import("./pages/world/PositionsPage"));
const CrossRatesPage = lazy(() => import("./pages/world/CrossRatesPage"));
const RealValuePage = lazy(() => import("./pages/world/RealValuePage"));
const WorldYieldsPage = lazy(() => import("./pages/world/WorldYieldsPage"));
const UsDebtPage = lazy(() => import("./pages/world/UsDebtPage"));
const BitcoinNetworkPage = lazy(() => import("./pages/world/BitcoinNetworkPage"));
const CryptoHoldersPage = lazy(() => import("./pages/world/CryptoHoldersPage"));
const WorldEconomyPage = lazy(() => import("./pages/world/WorldEconomyPage"));
const InvestorsPage = lazy(() => import("./pages/world/InvestorsPage"));
const InvestorPage = lazy(() => import("./pages/world/InvestorPage"));
const ReservesPage = lazy(() => import("./pages/ReservesPage"));
const IndiaGrowthPage = lazy(() => import("./pages/IndiaGrowthPage"));
const IndiaInflationPage = lazy(() => import("./pages/IndiaInflationPage"));
const IndiaIndustryPage = lazy(() => import("./pages/IndiaIndustryPage"));
const IndiaJobsPage = lazy(() => import("./pages/IndiaJobsPage"));
const GovernmentFinancesPage = lazy(() => import("./pages/GovernmentFinancesPage"));
const MandiPricesPage = lazy(() => import("./pages/MandiPricesPage"));
const MutualFundsPage = lazy(() => import("./pages/MutualFundsPage"));
const MutualFundPage = lazy(() => import("./pages/MutualFundPage"));
const NpsPage = lazy(() => import("./pages/NpsPage"));
const HelpPage = lazy(() => import("./pages/HelpPage"));
const WatchlistPage = lazy(() => import("./pages/WatchlistPage"));
const PortfolioPage = lazy(() => import("./pages/PortfolioPage"));

// --- Professional branded loading screen ---
const candleVariants = {
  animate: (i: number) => ({
    scaleY: [0.3, 1, 0.5, 0.8, 0.3],
    transition: {
      duration: 1.4,
      repeat: Infinity,
      delay: i * 0.12,
      ease: [0.4, 0, 0.2, 1] as const,
    },
  }),
};

const PageFallback = () => (
  <div data-page-fallback className="min-h-svh bg-background flex flex-col items-center justify-center relative overflow-hidden">
    {/* Subtle grid background */}
    <div
      className="absolute inset-0 opacity-[0.02]"
      style={{
        backgroundImage: "linear-gradient(hsl(var(--foreground)) 1px, transparent 1px), linear-gradient(90deg, hsl(var(--foreground)) 1px, transparent 1px)",
        backgroundSize: "50px 50px",
      }}
    />


    <motion.div
      initial={{ opacity: 0, scale: 0.8 }}
      animate={{ opacity: 1, scale: 1 }}
      transition={{ duration: 0.4 }}
      className="relative z-10 flex flex-col items-center"
    >
      {/* Stock chart candlestick animation */}
      <div className="flex items-end gap-1.5 h-16 mb-6">
        {[0, 1, 2, 3, 4, 5, 6].map((i) => (
          <motion.div
            key={i}
            className={`w-2 rounded-sm origin-bottom ${i % 2 === 0 ? "bg-gain" : "bg-destructive/60"}`}
            style={{ height: "100%" }}
            custom={i}
            variants={candleVariants}
            animate="animate"
          />
        ))}
      </div>

      {/* Brand text */}
      <motion.div
        className="text-center"
        initial={{ opacity: 0, y: 10 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ delay: 0.2 }}
      >
        <h2 className="font-heading text-lg font-bold text-foreground tracking-wide">
          Rajat Finance
        </h2>
        <p className="text-xs text-muted-foreground mt-1">Loading market data...</p>
      </motion.div>

      {/* Progress line */}
      <div className="w-48 h-0.5 bg-muted rounded-full mt-5 overflow-hidden">
        <motion.div
          className="h-full bg-secondary rounded-full"
          initial={{ x: "-100%" }}
          animate={{ x: "100%" }}
          transition={{ duration: 1.2, repeat: Infinity, ease: "easeInOut" }}
          style={{ width: "40%" }}
        />
      </div>
    </motion.div>
  </div>
);

const AnimatedRoutes = () => {
  const location = useLocation();

  /*
   * The page starts at the top when the NEW page mounts, not when the URL
   * changes. useScrollToHash resets on the URL change, but with mode="wait" the
   * old page is still on screen for its exit animation - measured on the live
   * site, a phone-width About -> Contact tap once showed Contact at the old
   * page's bottom offset 200ms after the click. Resetting here runs after the
   * exit and before the new page paints. Hash links keep their target; Back,
   * Forward and reload return to the remembered offset (lib/scroll-memory).
   */
  const navType = useNavigationType();
  const resetScroll = () => {
    applyNavigationScroll(scrollMemoryKey(location.key, location.pathname), navType, location.hash);
  };

  return (
    <AnimatePresence mode="wait" initial={false} onExitComplete={resetScroll}>
      <Routes location={location}>
        <Route path="/" element={<Index />} />
        <Route path="/about" element={<AboutPage />} />
        <Route path="/services" element={<ServicesPage />} />
        <Route path="/apps" element={<AppsPage />} />
        <Route path="/unlisted-space" element={<UnlistedSpacePage />} />
        <Route path="/unlisted-space/:slug" element={<UnlistedCompanyPage />} />
        <Route path="/team" element={<TeamPage />} />
        <Route path="/contact" element={<ContactPage />} />
        <Route path="/admin" element={<AdminPage />} />
        <Route path="/pricing" element={<PricingPage />} />
            <Route path="/open-account" element={<OpenAccountPage />} />
        <Route path="/screener" element={<StockScreenerPage />} />
        <Route path="/fno" element={<FnODashboardPage />} />
        <Route path="/holidays" element={<HolidayCalendarPage />} />
        <Route path="/52-week-tracker" element={<Week52TrackerPage />} />
        <Route path="/markets/gift-nifty" element={<GiftNiftyPage />} />
        <Route path="/commodities" element={<CommoditiesPage />} />
        {/* Merged into /commodities in Oct 2026; nginx 301s the URL, this covers in-app links. */}
        <Route path="/commodity-research" element={<Navigate to="/commodities#research" replace />} />
        <Route path="/fii-dii-data" element={<FiiDiiPage />} />
        <Route path="/bulk-block-deals" element={<BulkBlockDealsPage />} />
        <Route path="/bulk-block-deals/investors" element={<InvestorDealsIndexPage />} />
        <Route path="/bulk-block-deals/investor/:slug" element={<InvestorDealsPage />} />
        <Route path="/surveillance" element={<SurveillancePage />} />
        <Route path="/screens" element={<ScreensPage />} />
        <Route path="/screens/:id" element={<ScreensPage />} />
        <Route path="/economy" element={<EconomyPage />} />
        <Route path="/economy/rates" element={<EconomyRatesPage />} />
        <Route path="/economy/calendar" element={<EconomyCalendarPage />} />
        <Route path="/economy/reserves" element={<ReservesPage />} />
        <Route path="/economy/growth" element={<IndiaGrowthPage />} />
        <Route path="/economy/inflation" element={<IndiaInflationPage />} />
        <Route path="/economy/industry" element={<IndiaIndustryPage />} />
        <Route path="/economy/jobs" element={<IndiaJobsPage />} />
        <Route path="/economy/government" element={<GovernmentFinancesPage />} />
        <Route path="/commodities/mandi-prices" element={<MandiPricesPage />} />
        <Route path="/regulatory-updates" element={<RegulatoryUpdatesPage />} />
        <Route path="/updates" element={<UpdatesPage />} />
        <Route path="/results-calendar" element={<ResultsCalendarPage />} />
        <Route path="/before-results" element={<BeforeResultsPage />} />
        <Route path="/etfs" element={<EtfsPage />} />
        <Route path="/etfs/:symbol" element={<EtfPage />} />
        <Route path="/bonds" element={<BondsPage />} />
        <Route path="/bonds/government" element={<BondListPage key="government" section={BOND_SECTIONS[0]} />} />
        <Route path="/bonds/treasury-bills" element={<BondListPage key="bills" section={BOND_SECTIONS[1]} />} />
        <Route path="/bonds/state" element={<BondListPage key="state" section={BOND_SECTIONS[2]} />} />
        <Route path="/bonds/company" element={<BondListPage key="company" section={BOND_SECTIONS[3]} />} />
        <Route path="/bonds/gold" element={<GoldBondsPage />} />
        <Route path="/markets/currency" element={<CurrencyDerivativesPage />} />
        <Route path="/markets/volatility" element={<FoVolatilityPage />} />
        <Route path="/markets/delivery" element={<DeliveryPage />} />
        <Route path="/markets/borrowing" element={<BorrowingPage />} />
        <Route path="/markets/activity" element={<MarketActivityPage />} />
        <Route path="/markets/industries" element={<IndustriesPage />} />
        <Route path="/markets/returns-by-year" element={<ReturnsByYearPage />} />
        <Route path="/us-drug-approvals" element={<UsDrugsPage />} />
        <Route path="/global-markets" element={<GlobalMarketsPage />} />
        <Route path="/global-markets/compare" element={<MarketComparePage />} />
        <Route path="/global-markets/screener" element={<WorldScreenerPage />} />
        <Route path="/global-markets/movers" element={<WorldMoversPage />} />
        <Route path="/global-markets/sectors" element={<WorldSectorsPage />} />
        <Route path="/global-markets/sectors/:sector" element={<WorldSectorPage />} />
        <Route path="/global-markets/results" element={<WorldResultsPage />} />
        <Route path="/global-markets/lists/:list" element={<WorldListPage />} />
        <Route path="/global-markets/moves-together" element={<MovesTogetherPage />} />
        <Route path="/global-markets/indian-shares-abroad" element={<SharesAbroadPage />} />
        <Route path="/global-markets/compare-companies" element={<CompareCompaniesPage />} />
        <Route path="/global-markets/invest" element={<WorldInvestPage />} />
        {/* Pages beside an asset class's overview: ASSET_TABS in the market catalog lists them for the menu and the build. */}
        <Route path="/global-markets/commodities/oil-supply" element={<OilSupplyPage />} />
        <Route path="/global-markets/commodities/farm-supply" element={<FarmSupplyPage />} />
        <Route path="/global-markets/commodities/mining" element={<MiningPage />} />
        <Route path="/global-markets/commodities/positions" element={<PositionsPage market="commodities" />} />
        <Route path="/global-markets/currencies/cross-rates" element={<CrossRatesPage />} />
        <Route path="/global-markets/currencies/real-value" element={<RealValuePage />} />
        <Route path="/global-markets/currencies/positions" element={<PositionsPage market="currencies" />} />
        <Route path="/global-markets/bonds/world-yields" element={<WorldYieldsPage />} />
        <Route path="/global-markets/bonds/us-debt" element={<UsDebtPage />} />
        <Route path="/global-markets/crypto/bitcoin-network" element={<BitcoinNetworkPage />} />
        <Route path="/global-markets/crypto/holders" element={<CryptoHoldersPage />} />
        <Route path="/global-markets/economy" element={<WorldEconomyPage />} />
        <Route path="/global-markets/investors" element={<InvestorsPage />} />
        <Route path="/global-markets/investors/:slug" element={<InvestorPage />} />
        {/* A country's own pages. MARKET_TABS in the market catalog keeps companies off these addresses. */}
        <Route path="/global-markets/:market/stocks" element={<WorldScreenerPage />} />
        <Route path="/global-markets/:market/movers" element={<WorldMoversPage />} />
        <Route path="/global-markets/:market/sectors" element={<WorldSectorsPage />} />
        <Route path="/global-markets/:market/results" element={<WorldResultsPage />} />
        <Route path="/global-markets/:market/economy" element={<MarketEconomyPage />} />
        <Route path="/global-markets/:market" element={<MarketPage />} />
        <Route path="/global-markets/:market/:item" element={<InstrumentPage />} />
        <Route path="/mutual-funds" element={<MutualFundsPage />} />
        <Route path="/mutual-funds/:slug" element={<MutualFundPage />} />
        <Route path="/directors" element={<DirectorsPage />} />
        <Route path="/directors/:slug" element={<DirectorPage />} />
        <Route path="/orders-and-deals" element={<OrdersDealsPage />} />
        <Route path="/daily" element={<DailyPage />} />
        <Route path="/daily/:date" element={<DailyPage />} />
        <Route path="/connections" element={<ConnectionsPage />} />
        <Route path="/large-holders" element={<LargeHoldersPage />} />
        <Route path="/insider-trades" element={<InsiderTradesPage />} />
        <Route path="/credit-ratings" element={<CreditRatingsPage />} />
        <Route path="/calendar" element={<MarketCalendarPage />} />
        <Route path="/themes" element={<ThemesPage />} />
        <Route path="/themes/:slug" element={<ThemePage />} />
        <Route path="/reits" element={<TrustsPage />} />
        <Route path="/reits/:symbol" element={<TrustPage />} />
        <Route path="/nps" element={<NpsPage />} />
        <Route path="/nps/:slug" element={<NpsSchemePage />} />
        <Route path="/markets/:list" element={<MarketMoversPage />} />
        <Route path="/market-pulse" element={<MarketPulsePage />} />
        <Route path="/auth" element={<AuthPage />} />
        <Route path="/reset-password" element={<ResetPasswordPage />} />
        <Route path="/margin-calculator" element={<MarginCalculatorPage />} />
        <Route path="/brokerage-calculator" element={<BrokerageCalculatorPage />} />
        <Route path="/compare" element={<StockComparisonPage />} />
        <Route path="/learn" element={<LearningCenterPage />} />
        <Route path="/banner-manager" element={<BannerManagerPage />} />
        <Route path="/products" element={<ProductsPage />} />
        <Route path="/depository-services" element={<DepositoryServicesPage />} />
        <Route path="/fund-transfer" element={<FundTransferPage />} />
        <Route path="/downloads" element={<DownloadsPage />} />
        <Route path="/careers" element={<CareersPage />} />
        <Route path="/privacy-policy" element={<PrivacyPolicyPage />} />
        <Route path="/cookie-policy" element={<CookiePolicyPage />} />
        <Route path="/terms" element={<TermsOfUsePage />} />
        <Route path="/disclaimer" element={<DisclaimerPage />} />
        <Route path="/investor-corner" element={<InvestorCornerPage />} />
        <Route path="/reports" element={<ReportsPage />} />
        <Route path="/learn/recommendations" element={<Navigate to="/learn" replace />} />
        <Route path="/learn/glossary" element={<GlossaryPage />} />
        <Route path="/learn/:slug" element={<ArticlePage />} />
        <Route path="/stock/:symbol" element={<StockPage />} />
        <Route path="/ipo" element={<IpoPage />} />
        <Route path="/ipo/:slug" element={<IpoDetailPage />} />
        <Route path="/ipo-statistics" element={<IpoStatisticsPage />} />
        <Route path="/ipo-pipeline" element={<IpoPipelinePage />} />
        <Route path="/indices" element={<MarketListsHubPage />} />
        <Route path="/indices/:slug" element={<MarketListPage kind="index" />} />
        <Route path="/sectors/:slug" element={<MarketListPage kind="sector" />} />
        <Route path="/sip-calculator" element={<SIPCalculatorPage />} />
        <Route path="/calculators" element={<CalculatorsHubPage />} />
        <Route path="/lumpsum-calculator" element={<LumpsumCalculatorPage />} />
        <Route path="/step-up-sip-calculator" element={<StepUpSipCalculatorPage />} />
        <Route path="/past-value-calculator" element={<PastValueCalculatorPage />} />
        <Route path="/swp-calculator" element={<SwpCalculatorPage />} />
        <Route path="/cagr-calculator" element={<CagrCalculatorPage />} />
        <Route path="/xirr-calculator" element={<XirrCalculatorPage />} />
        <Route path="/stock-average-calculator" element={<StockAverageCalculatorPage />} />
        <Route path="/capital-gains-tax-calculator" element={<CapitalGainsTaxCalculatorPage />} />
        <Route path="/option-value-calculator" element={<OptionValueCalculatorPage />} />
        <Route path="/income-tax-calculator" element={<IncomeTaxCalculatorPage />} />
        <Route path="/tax-loss-harvesting-calculator" element={<TaxLossHarvestingCalculatorPage />} />
        <Route path="/tax-saving-investments" element={<TaxSavingInvestmentsPage />} />
        <Route path="/help" element={<HelpPage />} />
        <Route path="/watchlist" element={<WatchlistPage />} />
        <Route path="/portfolio" element={<PortfolioPage />} />
        {/* ADD ALL CUSTOM ROUTES ABOVE THE CATCH-ALL "*" ROUTE */}
        <Route path="*" element={<NotFound />} />
      </Routes>
    </AnimatePresence>
  );
};

/**
 * Market data changes by the minute at most, so a query with no staleTime of its own is
 * fresh for a minute: moving between pages reuses it instead of refetching on every mount,
 * and returning to the tab does not refetch everything at once. Live panels set their own
 * staleTime or refetchInterval.
 */
const DEFAULT_STALE_MS = 60_000;

export const queryClient = new QueryClient({
  defaultOptions: { queries: { staleTime: DEFAULT_STALE_MS, refetchOnWindowFocus: false } },
});

// scripts/prerender.js waits on this until no query is in flight, so a panel
// that loads after the page's own data is captured with its content, never
// its skeleton.
if (isPrerender()) {
  const w = window as Window & { __PRERENDER_QC__?: QueryClient; __PRERENDER_STATE__?: () => string };
  w.__PRERENDER_QC__ = queryClient;
  // The capture writes this into the page, so the browser starts from the data
  // the static HTML was drawn from instead of every query's loading state.
  w.__PRERENDER_STATE__ = () => JSON.stringify(pickDehydrated(dehydrate(queryClient)));
} else {
  // Each query keeps the time it was fetched at the build, so its own staleTime
  // still decides when it refetches.
  const shipped = readPrerenderedState();
  if (shipped) hydrate(queryClient, shipped as DehydratedState);
}

/**
 * Bridges the stored motion preference into Motion itself.
 *
 * This governs how Motion applies its own animations. It is deliberately NOT
 * the whole story: Motion's `useReducedMotion()` reads the media query directly
 * and ignores this setting, so components that branch on it use
 * `usePrefersReducedMotion()` from the context instead. Both layers are needed
 * — this one for declarative `animate`/`whileInView` props, that one for the
 * eleven components that make their own decisions.
 */
const MotionProvider = ({ children }: { children: ReactNode }) => {
  const { preference } = useMotionPreference();
  return (
    /* One default curve for every Motion animation on the site. Around 90
       of them specified no easing at all and silently fell back to Motion's
       default, which is why the same reveal felt different from page to
       page. Anything that sets its own `ease` still wins. */
    <MotionConfig reducedMotion={toMotionConfigValue(preference)} transition={{ ease: EASE_OUT }}>
      {children}
    </MotionConfig>
  );
};

const App = () => (
  <HelmetProvider>
    <LanguageProvider>
    <QueryClientProvider client={queryClient}>
      <MotionPreferenceProvider>
      <MotionProvider>
      <TooltipProvider>
        <LiveMarketProvider>
        <Toaster />
        <Sonner />
        <BrowserRouter>
          <AuthProvider>
            <PageTracker />
            <ScrollToHash />
            <SmoothScroll />
            <SmartPopup />
            <CookieConsent />
            <AskAI />
            <SiteSearch />
            <MobileTabBar />
            <ErrorBoundary>
              <Suspense fallback={<PageFallback />}>
                <AnimatedRoutes />
              </Suspense>
            </ErrorBoundary>
          </AuthProvider>
        </BrowserRouter>
      </LiveMarketProvider>
    </TooltipProvider>
      </MotionProvider>
      </MotionPreferenceProvider>
  </QueryClientProvider>
    </LanguageProvider>
  </HelmetProvider>
);

export default App;
