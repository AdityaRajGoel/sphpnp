import { useState } from "react";
import { Link, useLocation } from "react-router-dom";
import { Home, LineChart, Search, Rocket, Sparkles } from "lucide-react";
import StockSearchDialog from "@/components/stock/StockSearchDialog";
import { openAskAI } from "@/components/assistant/ask-ai-events";

/** Pages that own the whole screen: sign-in, admin, the account flow. */
const HIDDEN = /^\/(auth|admin|reset-password|banner-manager|open-account)/;
/** Which tab a page belongs to, so the right one reads as current. */
const MARKETS = /^\/(market-pulse|markets|indices|commodities|fii-dii-data|bulk-block-deals|surveillance|etfs|nps|mutual-funds|global-markets|economy|results-calendar|before-results|updates|regulatory-updates|reports|screener|screens|stock|compare|52-week-tracker|fno)/;

const tab = "flex min-h-14 min-w-0 flex-1 flex-col items-center justify-center gap-0.5 text-xs font-medium transition-colors active:scale-[0.97]";
const tone = (on: boolean) => (on ? "text-secondary" : "text-muted-foreground hover:text-foreground");

/**
 * The phone and tablet navigation: five thumb-reach tabs fixed to the bottom of
 * the screen, hidden from lg up (desktops have the header menu). Search opens the
 * stock search; Ask AI opens the assistant, so nothing floats over the page.
 *
 * It never moves. It used to ride up on --consent-dock-height when the cookie
 * prompt opened, and on a first visit - every visitor from Google - that
 * 118 px jump of a fixed bar was a layout shift of 0.031 on every page. The
 * prompt now opens above it instead (--tabbar-height, index.css).
 */
export default function MobileTabBar() {
  const { pathname } = useLocation();
  const [searchOpen, setSearchOpen] = useState(false);
  if (HIDDEN.test(pathname)) return null;

  return (
    <>
      <nav
        aria-label="Quick navigation"
        data-tabbar
        className="[html[data-menu-open]_&]:hidden fixed inset-x-0 bottom-0 z-40 border-t border-border bg-card/95 pb-[env(safe-area-inset-bottom)] backdrop-blur supports-[backdrop-filter]:bg-card/85 lg:hidden print:hidden"
      >
        <ul className="mx-auto flex max-w-lg">
          <li className="flex min-w-0 flex-1">
            <Link to="/" aria-current={pathname === "/" ? "page" : undefined} className={`${tab} ${tone(pathname === "/")}`}>
              <Home className="h-5 w-5" aria-hidden /> Home
            </Link>
          </li>
          <li className="flex min-w-0 flex-1">
            <Link to="/market-pulse" aria-current={MARKETS.test(pathname) ? "page" : undefined} className={`${tab} ${tone(MARKETS.test(pathname))}`}>
              <LineChart className="h-5 w-5" aria-hidden /> Markets
            </Link>
          </li>
          <li className="flex min-w-0 flex-1">
            <button type="button" aria-haspopup="dialog" onClick={() => setSearchOpen(true)} className={`${tab} ${tone(false)}`}>
              <span className="grid h-9 w-9 place-items-center rounded-full bg-primary text-primary-foreground shadow-elev-1">
                <Search className="h-[18px] w-[18px]" aria-hidden />
              </span>
              <span className="sr-only">Search stocks</span>
            </button>
          </li>
          <li className="flex min-w-0 flex-1">
            <Link to="/ipo" aria-current={pathname.startsWith("/ipo") ? "page" : undefined} className={`${tab} ${tone(pathname.startsWith("/ipo"))}`}>
              <Rocket className="h-5 w-5" aria-hidden /> IPO
            </Link>
          </li>
          <li className="flex min-w-0 flex-1">
            <button type="button" onClick={openAskAI} aria-haspopup="dialog" className={`${tab} ${tone(false)}`}>
              <Sparkles className="h-5 w-5" aria-hidden /> Ask AI
            </button>
          </li>
        </ul>
      </nav>
      <StockSearchDialog open={searchOpen} onOpenChange={setSearchOpen} />
    </>
  );
}
