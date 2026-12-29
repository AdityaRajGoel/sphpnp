import { Clock } from "lucide-react";
import { useState, useEffect, useRef } from "react";

import { Link } from "react-router-dom";
import { useLiveMarket, LiveStock } from "@/hooks/useLiveMarket";
import { useIsMobile } from "@/hooks/use-mobile";

interface TickerRowProps {
  items: LiveStock[];
  direction?: "left" | "right";
  bgClass?: string;
  textClass?: string;
}

import MarqueeExport from "react-fast-marquee";
import { usePrefersReducedMotion } from "@/contexts/MotionPreferenceContext";

/**
 * Unwrapped rather than used directly, because the default import cannot be
 * trusted to be the component.
 *
 * react-fast-marquee is CJS-only (no `module`, no `exports`, no `type`), and
 * Vite 8's rolldown interop pre-bundles it ending in
 * `export default require_dist()` - which hands us the module's `exports`
 * OBJECT, `{ __esModule: true, default: Marquee }`, instead of
 * `exports.default`. Rendering that object is React error #130 ("element type
 * is invalid ... got: object"), which took the entire homepage down to the
 * error boundary in production while every unit test passed: Vitest transforms
 * this dependency through a different path that interops it correctly, so no
 * amount of unit testing could have seen it. The Playwright check in
 * e2e/smoke.spec.ts is what guards this now.
 *
 * The unwrap is written to be correct either way, so it does not have to be
 * revisited when the interop is fixed upstream: a properly interoped default is
 * a forwardRef object with no `default` key, so it falls through unchanged.
 * It is the only CJS-only default import in src/ - verified by scanning every
 * bare default import against its package's module format - so this stays a
 * one-line local fix rather than a bundler config change.
 */
const Marquee = (MarqueeExport as unknown as { default?: typeof MarqueeExport })
  .default ?? MarqueeExport;

const PriceCell = ({ item }: { item: LiveStock }) => {
  const [flash, setFlash] = useState<"up" | "down" | null>(null);
  const prevPrice = useRef(item.price);

  useEffect(() => {
    if (prevPrice.current !== item.price) {
      const prevNum = parseFloat(prevPrice.current.replace(/[,₹]/g, ''));
      const newNum = parseFloat(item.price.replace(/[,₹]/g, ''));
      if (!isNaN(prevNum) && !isNaN(newNum) && prevNum !== newNum) {
        setFlash(newNum > prevNum ? "up" : "down");
        const timer = setTimeout(() => setFlash(null), 1200);
        prevPrice.current = item.price;
        return () => clearTimeout(timer);
      }
      prevPrice.current = item.price;
    }
  }, [item.price]);

  return (
    <span
      className={`tabular-nums transition-colors duration-slow ${
        flash === "up" ? "text-emerald-300" : flash === "down" ? "text-red-300" : "text-white/85"
      }`}
    >
      {item.price}
    </span>
  );
};

/** Where an item leads: a stock to its own page, MCX contracts and rupee pairs to commodities (which quotes USD/INR), India VIX to market pulse. Every item used to open the screener. */
export const tickerItemHref = (item: LiveStock): string =>
  item.symbol ? `/stock/${encodeURIComponent(item.symbol)}`
    : item.source === "MCX" || item.unit || /\/INR$/i.test(item.name) ? "/commodities"
      : "/market-pulse";

/** A move that rounds to zero is neither up nor down: "+0.00%" used to show red. */
const isFlat = (change: string) => /^[+-]?0(\.0+)?%$/.test(change.trim());
/** "-0.00%" and "+0.00%" read as "0.00%": a move that rounds to zero has no direction. */
export const showChange = (change: string) => (isFlat(change) ? change.trim().replace(/^[+-]/, "") : change.replace(/^-/, "−"));

const TickerRow = ({ items, direction = "left", bgClass = "bg-brand-charcoal", textClass = "text-primary-foreground" }: TickerRowProps) => {
  const prefersReducedMotion = usePrefersReducedMotion();

  return (
    <div className={`print:hidden ${bgClass} ${textClass} py-1 md:py-1.5 overflow-hidden whitespace-nowrap relative border-b border-black/5 dark:border-white/5`}>
      {/* Edge fades. They were solid 64px blocks in the light-theme navy, so they
          hid prices outright and showed as two off-colour slabs in dark mode. */}
      <div aria-hidden className="absolute left-0 top-0 bottom-0 w-10 z-10 pointer-events-none bg-gradient-to-r from-[#1a1f2e] dark:from-brand-charcoal to-transparent" />
      <div aria-hidden className="absolute right-0 top-0 bottom-0 w-10 z-10 pointer-events-none bg-gradient-to-l from-[#1a1f2e] dark:from-brand-charcoal to-transparent" />
      {items.length === 0 && <p className="px-4 text-xs text-white/70">Live prices are unavailable right now.</p>}

      {/* autoFill repeats the items until one copy spans the row: without it each copy
          is stretched to the row's width, and the 10 commodities (2,288px) left a blank
          stretch before GOLD on any screen wider than that (272px at 2560, 1,152px at 3440). */}
      <Marquee
        autoFill
        speed={100}
        gradient={false}
        pauseOnHover={true}
        direction={direction}
        play={!prefersReducedMotion}
        className="flex items-center"
      >
        {items.map((item) => (
          // Keyed by name, not position: the price flash belongs to the instrument.
          <Link
            key={item.name}
            to={tickerItemHref(item)}
            aria-label={`${item.name} ${item.unit ? `${item.unit} ` : ""}${item.price}, ${showChange(item.change)}`}
            className="relative inline-flex items-center gap-1 md:gap-1.5 text-xs md:text-sm cursor-pointer select-none px-1 md:px-1.5 py-2.5 -my-2 rounded-md hover:bg-white/10 transition-colors group"
          >
            <span className="font-semibold text-white">{item.name}</span>
            {item.unit ? <span className="opacity-50 text-xs md:text-xs">{item.unit}</span> : null}
            <PriceCell item={item} />
            {/* Green up, red down, as on every exchange screen: gold and orange were
                both warm and hard to tell apart at a glance. Mono so digits hold still. */}
            <span className={`tabular-nums text-xs md:text-xs ${isFlat(item.change) ? "text-white/60" : item.up ? "text-emerald-400" : "text-red-400"}`}>
              {showChange(item.change)}
            </span>
            <span aria-hidden className="text-white/20 text-sm mx-0.5">·</span>
          </Link>
        ))}
      </Marquee>
    </div>
  );
};

const formatTradingDate = (dateStr: string) => {
  const [year, month, day] = dateStr.split('-').map(Number);
  const date = new Date(year, month - 1, day);
  return date.toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" });
};

const useCountdown = (targetISO: string | null) => {
  const [remaining, setRemaining] = useState("");
  const [isMounted, setIsMounted] = useState(false);

  useEffect(() => {
    setIsMounted(true);
  }, []);

  useEffect(() => {
    if (!targetISO) { setRemaining(""); return; }
    
    const update = () => {
      const diff = new Date(targetISO).getTime() - Date.now();
      if (diff <= 0) { setRemaining(""); return; }
      
      const hours = Math.floor(diff / 3600000);
      const mins = Math.floor((diff % 3600000) / 60000);
      const secs = Math.floor((diff % 60000) / 1000);
      
      if (hours > 0) {
        setRemaining(`${hours}h ${mins}m ${secs}s`);
      } else if (mins > 0) {
        setRemaining(`${mins}m ${secs}s`);
      } else {
        setRemaining(`${secs}s`);
      }
    };

    update();
    const timer = setInterval(update, 1000);
    return () => clearInterval(timer);
  }, [targetISO]);

  return isMounted ? remaining : "";
};

const CountdownTimer = ({ fetchedAt, marketOpen }: { fetchedAt: string | null, marketOpen: boolean }) => {
  const [countdown, setCountdown] = useState(60);
  const [isMounted, setIsMounted] = useState(false);

  useEffect(() => {
    setIsMounted(true);
  }, []);

  useEffect(() => {
    if (!fetchedAt) return;
    const fetchTime = new Date(fetchedAt).getTime();
    const interval = marketOpen ? 60 : 300;
    
    const timer = setInterval(() => {
      if (document.hidden) return; // Skip updates when tab is hidden
      const elapsed = Math.floor((Date.now() - fetchTime) / 1000);
      const remaining = Math.max(0, interval - elapsed);
      setCountdown(remaining);
    }, 1000);

    return () => clearInterval(timer);
  }, [fetchedAt, marketOpen]);

  if (!isMounted || !marketOpen) return null;

  return (
    <span className="text-xs text-primary-foreground/70 font-medium">
      {countdown > 0 ? `↻ ${countdown}s` : "Updating..."}
    </span>
  );
};

// Shimmer strip shown while live prices are being fetched (avoids flashing stale/fake numbers)
const TickerSkeleton = ({ rows = 2 }: { rows?: number }) => {
  const pills = Array.from({ length: 8 });
  return (
    <div aria-live="polite" aria-busy="true" className="flex h-full flex-col bg-[#1a1f2e] dark:bg-brand-charcoal text-white">
      {Array.from({ length: rows }).map((_, r) => (
        <div key={r} className={`flex flex-1 items-center gap-4 md:gap-6 px-4 overflow-hidden ${r > 0 ? "border-t border-white/5" : ""}`}>
          <span className="text-xs text-white/70 font-medium shrink-0 flex items-center gap-1.5">
            <span className="w-1.5 h-1.5 rounded-full bg-brand-gold" /> Loading live prices…
          </span>
          {pills.map((_, i) => (
            <div key={i} className="inline-flex items-center gap-1.5 shrink-0">
              <div className="h-3 w-12 rounded bg-white/15 animate-pulse" />
              <div className="h-3 w-10 rounded bg-white/10 animate-pulse" />
              <div className="h-3 w-8 rounded-full bg-white/10 animate-pulse" />
            </div>
          ))}
        </div>
      ))}
    </div>
  );
};

const SHORT_STATUS: Record<string, string> = {
  "Market Open": "Open", "Pre-Market": "Pre-open", "After Hours": "Closed", "Market Holiday": "Holiday", "Market Closed": "Closed",
};

const StockTicker = () => {
  const isMobile = useIsMobile();
  const { stocks, commodities, fetchedAt, marketOpen, marketStatusText, marketHoliday, lastTradingDate, nextMarketOpen, marketClose, loading } = useLiveMarket();
  const statusLabel = marketHoliday ? `Market holiday: ${marketHoliday}` : marketStatusText;
  const nextOpenCountdown = useCountdown(nextMarketOpen);
  const closeCountdown = useCountdown(marketClose);

  // Fixed height: the skeleton used to be shorter than the loaded rows, so every
  // page on the site dropped by 13-23px the moment live prices arrived. Both
  // states now fill the same box.
  // Hidden on phones: they already get the index strip above the header.
  return (
    <div className="on-dark print:hidden border-b border-[#1a1f2e]/20 dark:border-brand-orange/20 bg-[#1a1f2e] dark:bg-brand-charcoal relative h-9 max-md:hidden md:h-[78px] overflow-hidden">
      {loading ? (
        <TickerSkeleton rows={isMobile ? 1 : 2} />
      ) : (
        <>
          <TickerRow items={stocks} direction="left" bgClass="bg-[#1a1f2e] dark:bg-brand-charcoal" textClass="text-white" />
          {!isMobile && (
            <>
              <div className="h-px bg-white/5 dark:bg-brand-orange/15" />
              <TickerRow items={commodities} direction="right" bgClass="bg-[#1a1f2e] dark:bg-brand-charcoal/95" textClass="text-white" />
            </>
          )}
        </>
      )}

      {/* Market status bar — solid fade background so scrolling prices don't show
          through. Full height on mobile because there is only one ticker row
          there and it is taller than this bar: at a fixed h-6 the prices scrolled
          out from under the badge and collided with it. Desktop keeps the short
          bar so it masks only the first of the two rows. The fade runway also
          has to be wide enough that the gradient is fully opaque before the
          badge starts, or text reads through underneath it. */}
      {/* On a phone the badge alone, one word: the countdowns and a 56px fade used to
          cover most of the single ticker row. */}
      <div className="absolute top-0 right-0 h-full md:h-7 flex items-center gap-2 z-20 pl-6 md:pl-14 pr-2 bg-[#1a1f2e] dark:bg-brand-charcoal">
        {/* Status badge */}
        <div title={statusLabel} aria-label={statusLabel} role="status" className={`flex items-center gap-1.5 px-2 py-0.5 rounded-full ${
          marketOpen 
            ? "bg-secondary/20 border border-secondary/30" 
            : marketStatusText === "Pre-Market"
              ? "bg-brand-orange/20 border border-brand-orange/30"
              : marketStatusText === "After Hours"
                ? "bg-white/10 border border-white/15"
                : "bg-destructive/15 border border-destructive/20"
        }`}>
          <span className={`w-1.5 h-1.5 rounded-full ${
            marketOpen ? "bg-secondary animate-pulse" 
            : marketStatusText === "Pre-Market" ? "bg-brand-orange animate-pulse"
            : marketStatusText === "After Hours" ? "bg-white/60"
            : "bg-destructive/60"
          }`} />
          <span className={`text-xs font-semibold ${
            marketOpen ? "text-secondary" 
            : marketStatusText === "Pre-Market" ? "text-brand-orange"
            : marketStatusText === "After Hours" ? "text-white/80"
            : "text-[#ff8a8a]"
          }`}>
            <span className="md:hidden" aria-hidden>{SHORT_STATUS[marketStatusText] ?? "Closed"}</span>
            <span className="hidden md:inline" aria-hidden>{statusLabel}</span>
          </span>
        </div>

        {/* Countdown / date info */}
        {marketOpen && closeCountdown && (
          <span className="text-xs text-primary-foreground/50 font-medium hidden md:flex items-center gap-1">
            <Clock className="w-2.5 h-2.5" />
            Closes in {closeCountdown}
          </span>
        )}
        {!marketOpen && nextOpenCountdown && (
          <span className="text-xs text-primary-foreground/50 font-medium hidden md:flex items-center gap-1">
            <Clock className="w-2.5 h-2.5" />
            Opens in {nextOpenCountdown}
          </span>
        )}
        {!marketOpen && lastTradingDate && !nextOpenCountdown && (
          <span className="text-xs text-primary-foreground/70 font-medium hidden md:inline">
            Closing: {formatTradingDate(lastTradingDate)}
          </span>
        )}
        {marketOpen && !isMobile && (
          <CountdownTimer fetchedAt={fetchedAt} marketOpen={marketOpen} />
        )}
      </div>
    </div>
  );
};

export default StockTicker;
