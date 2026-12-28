import { Link } from "react-router-dom";
import Header from "@/components/Header";
import Footer from "@/components/Footer";
import SEOHead from "@/components/SEOHead";
import VisibleBreadcrumbs from "@/components/VisibleBreadcrumbs";
import WhatsAppButton from "@/components/WhatsAppButton";
import StockDeals from "@/components/stock/StockDeals";
import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import { LoadingNotice } from "@/components/ui/loading-notice";
import { useStockMarketData } from "@/hooks/useStockMarketData";
import type { EodBar } from "@/lib/lite-stock";
import { istToday, shortDate } from "@/lib/market-data";
import { offListNote } from "@/lib/off-list-stock";
import { COMPANY_MAIN, COMPANY_STACK } from "@/lib/page-layout";
import NotFound from "@/pages/NotFound";

const LINK = "font-medium text-secondary underline-offset-2 hover:underline";
const rupees = (v: number) => `₹${v.toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

/**
 * /stock/:symbol for a symbol NSE's securities list does not carry though we hold its trades or
 * large deals: a company that merged, left or was renamed, or a trust. Boards, deals and filings
 * link here, and used to end at "No page at this address". A symbol without either still does.
 */
export default function OffListStock({ symbol, last }: { symbol: string; last: EodBar | null }) {
  const market = useStockMarketData(symbol);
  const deals = market.data?.deals ?? [];
  if (!last && !market.isLoading && deals.length === 0) return <NotFound />;
  const name = deals.find((d) => d.company)?.company ?? symbol;
  const crumbs = [{ name: "Home", url: "/" }, { name: "Stocks", url: "/screener" }, { name: symbol }];
  return (
    <div className="min-h-svh bg-background">
      <SEOHead title={`${symbol} on NSE`} description={`What is on record for ${symbol}, which is not on NSE's list of company shares.`} noindex />
      <Header />
      <main id="main-content" className={COMPANY_MAIN}>
        <VisibleBreadcrumbs inset items={crumbs} />
        {!last && market.isLoading ? <div aria-busy="true"><LoadingNotice label={`Loading ${symbol}`} /></div> : (
          <div className={COMPANY_STACK}>
            <header>
              <h1 className="text-h1 break-words">{name}</h1>
              <Badge variant="outline" className="mt-2">{symbol}</Badge>
              <p className="mt-4 max-w-prose leading-relaxed text-muted-foreground">{offListNote(last?.trade_date ?? null, istToday())}</p>
            </header>
            {last && (
              <Card className="p-5">
                <dl className="grid grid-cols-2 gap-4 sm:max-w-md">
                  <div><dt className="text-xs text-muted-foreground">Last traded on NSE</dt><dd className="mt-0.5 text-lg font-semibold tabular-nums">{shortDate(last.trade_date)}</dd></div>
                  <div><dt className="text-xs text-muted-foreground">Last close</dt><dd className="mt-0.5 text-lg font-semibold tabular-nums">{rupees(last.close)}</dd></div>
                </dl>
              </Card>
            )}
            <StockDeals symbol={symbol} />
            <p className="flex flex-wrap gap-x-6 gap-y-2 text-sm">
              <Link to="/screener" className={LINK}>Stock screener</Link>
              <Link to="/bulk-block-deals" className={LINK}>Bulk and block deals</Link>
            </p>
          </div>
        )}
      </main>
      <WhatsAppButton />
      <Footer />
    </div>
  );
}
