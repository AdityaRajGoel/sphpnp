import { Phone, Mail, Menu, X as XIcon, Search, Star, ChevronDown } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useState, useRef, useCallback, useEffect, type KeyboardEvent, type MouseEvent } from "react";
import { motion, AnimatePresence } from "motion/react";
import BrandLogo from "@/components/BrandLogo";
import { Link, useLocation } from "react-router-dom";
import ThemeToggle from "@/components/ThemeToggle";
import { openSiteSearch } from "@/components/search/site-search-events";
import MotionToggle from "@/components/MotionToggle";
import MegaDropdown from "@/components/header/MegaDropdown";
import MobileMenu from "@/components/header/MobileMenu";
import MarketStrip from "@/components/header/MarketStrip";
import { activeSection, megaMenuItems } from "@/components/header/megaMenuData";
import LanguageSwitcher from "@/components/LanguageSwitcher";
import { useT } from "@/i18n/LanguageContext";
import { NAV_LABEL_KEYS } from "@/i18n/config";
import { useWatchlist } from "@/hooks/useWatchlist";
import { BRAND, PRIMARY_EMAIL } from "@/config/brand";

// Utility-bar links: 24px targets (WCAG 2.2) without growing the bar.
const UTIL_LINK = "inline-flex min-h-6 items-center gap-1.5 hover:text-secondary transition-colors";

/** Dark strip above the header: how to reach the branch, and the quieter links. Hidden on phones, upright or on their side (the footer has the same details). */
const UtilityBar = () => (
  <div className="hidden bg-hero py-1.5 text-primary-foreground sm:block [@media(orientation:landscape)_and_(max-height:500px)]:hidden">
    <div className="container mx-auto flex items-center justify-between gap-4 px-4 text-[13px]">
      <div className="flex items-center gap-3">
        <span className="flex items-center gap-1.5">
          <Phone className="h-3.5 w-3.5 text-secondary" aria-hidden />
          {BRAND.phones.map((ph, i) => (
            <span key={ph.href} className={i === 0 ? "inline-flex items-center gap-1.5" : "hidden items-center gap-1.5 lg:inline-flex"}>
              {i > 0 && <span className="text-primary-foreground/30" aria-hidden>·</span>}
              <a href={`tel:${ph.href}`} className={`${UTIL_LINK} ${i === 0 ? "font-medium" : ""}`}>{ph.display}</a>
            </span>
          ))}
        </span>
        <a href={`mailto:${PRIMARY_EMAIL}`} className={`${UTIL_LINK} hidden md:inline-flex`}>
          <Mail className="h-3.5 w-3.5" aria-hidden />{PRIMARY_EMAIL}
        </a>
        <span className="hidden items-center gap-1.5 text-primary-foreground/60 2xl:flex">
          <span className="h-1.5 w-1.5 rounded-full bg-secondary" aria-hidden />
          {BRAND.descriptor}
        </span>
      </div>
      <div className="flex items-center gap-4">
        <Link to="/investor-corner" className={`${UTIL_LINK} hidden lg:inline-flex`}>Investor Corner</Link>
        <Link to="/help" className={`${UTIL_LINK} hidden lg:inline-flex`}>Help</Link>
        <a href={BRAND.repoUrl} target="_blank" rel="noopener noreferrer" className={`${UTIL_LINK} hidden lg:inline-flex`}>
          <Star className="h-3 w-3" aria-hidden="true" />
          Star on GitHub
        </a>
      </div>
    </div>
  </div>
);

// First tab stop on every page (WCAG 2.4.1): past ~30 header controls to the
// content. Pages don't all have a <main>, so it falls back to what follows the header.
const skipToContent = (e: MouseEvent<HTMLAnchorElement>) => {
  e.preventDefault();
  const header = e.currentTarget.closest("header");
  // Some pages wrap the header in their <main>; skipping to that lands on the header again.
  const main = [...document.querySelectorAll<HTMLElement>("main")].find((m) => !header || !m.contains(header));
  const target = main ?? (header?.nextElementSibling as HTMLElement | null);
  if (!target) return;
  if (!target.hasAttribute("tabindex")) target.setAttribute("tabindex", "-1");
  target.focus({ preventScroll: true });
  target.scrollIntoView({ block: "start" });
};

const Header = () => {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [activeMenu, setActiveMenu] = useState<string | null>(null);
  const location = useLocation();
  const { t } = useT();
  const timeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const { watchlist } = useWatchlist();
  const [scrolled, setScrolled] = useState(false);
  const current = activeSection(location.pathname);

  // Compact, elevated header once the user scrolls past the hero fold. The ref
  // guard touches React state only when the value flips, not on every scroll.
  const isScrolledRef = useRef(false);
  useEffect(() => {
    const onScroll = () => {
      const next = window.scrollY > 24;
      if (next === isScrolledRef.current) return;
      isScrolledRef.current = next;
      setScrolled(next);
    };
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  // Publish the header's visible height for anything sticky beneath it (section
  // bars). On phones (and landscape phones) the header sticks 29px above the viewport,
  // so the market strip scrolls away and only the menu row stays: visible = height + top.
  const headerRef = useRef<HTMLElement>(null);
  useEffect(() => {
    const header = headerRef.current;
    if (!header) return;
    const publish = () => {
      const visible = header.offsetHeight + (parseFloat(getComputedStyle(header).top) || 0);
      document.documentElement.style.setProperty("--sticky-top", `${Math.max(0, visible)}px`);
    };
    const observer = new ResizeObserver(publish);
    observer.observe(header);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    setMobileMenuOpen(false);
    setActiveMenu(null);
  }, [location.pathname]);

  const handleMouseEnter = useCallback((label: string) => {
    if (timeoutRef.current) clearTimeout(timeoutRef.current);
    setActiveMenu(label);
  }, []);
  const handleMouseLeave = useCallback(() => {
    timeoutRef.current = setTimeout(() => setActiveMenu(null), 150);
  }, []);
  const handleDropdownMouseEnter = useCallback(() => {
    if (timeoutRef.current) clearTimeout(timeoutRef.current);
  }, []);

  // Keyboard access. The panel renders after the whole nav, so Tab alone would
  // never reach it: opening from the keyboard moves focus into the panel, Escape
  // returns it to the trigger, and tabbing off either end lands back in the nav.
  const triggerRefs = useRef<Record<string, HTMLButtonElement | null>>({});
  const focusPanelOnOpen = useRef(false);
  const openWithFocus = (label: string) => {
    focusPanelOnOpen.current = true;
    setActiveMenu(label);
  };
  const closeToTrigger = () => {
    const label = activeMenu;
    setActiveMenu(null);
    if (label) triggerRefs.current[label]?.focus();
  };
  useEffect(() => {
    if (!activeMenu || !focusPanelOnOpen.current) return;
    focusPanelOnOpen.current = false;
    // The open menu's own panel: during a cross-fade the closing one is still in the DOM.
    const id = requestAnimationFrame(() =>
      document.querySelector<HTMLElement>(`[data-nav-panel="${CSS.escape(activeMenu)}"]`)?.querySelector<HTMLElement>("a[href], button")?.focus(),
    );
    return () => cancelAnimationFrame(id);
  }, [activeMenu]);

  const onPanelKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    if (e.key === "Escape") {
      e.preventDefault();
      closeToTrigger();
      return;
    }
    if (e.key !== "Tab" || !activeMenu) return;
    const panel = e.currentTarget;
    const items = [...panel.querySelectorAll<HTMLElement>("a[href], button")];
    if (e.shiftKey && document.activeElement === items[0]) {
      e.preventDefault();
      closeToTrigger();
    } else if (!e.shiftKey && document.activeElement === items[items.length - 1]) {
      e.preventDefault();
      const trigger = triggerRefs.current[activeMenu];
      const focusables = [...document.querySelectorAll<HTMLElement>("header a[href], header button")].filter((el) => el.offsetParent !== null && !panel.contains(el));
      const next = trigger ? focusables[focusables.indexOf(trigger) + 1] : undefined;
      setActiveMenu(null);
      next?.focus();
    }
  };

  const navLabel = (label: string) => {
    const key = NAV_LABEL_KEYS[label];
    return key ? t(key) : label;
  };
  const openItem = megaMenuItems.find((m) => m.label === activeMenu && m.groups);

  return (
    <header ref={headerRef} className="sticky top-0 z-50 w-full max-sm:-top-[29px] [@media(orientation:landscape)_and_(max-height:500px)]:-top-[29px]" role="banner">
      <a
        href="#main-content"
        onClick={skipToContent}
        className="sr-only focus:not-sr-only focus:absolute focus:left-4 focus:top-2 focus:z-[60] focus:rounded-lg focus:bg-secondary focus:px-4 focus:py-2 focus:font-semibold focus:text-secondary-foreground "
      >
        Skip to main content
      </a>
      <MarketStrip />
      <UtilityBar />

      <div className={`relative bg-background transition-colors duration-base ease-out ${scrolled ? "border-b border-border/40 shadow-sm" : "border-b border-transparent"}`}>
        {/* Tighter padding and gaps under 360px: at 280px (folded phones) the row ran 6px wide. */}
        <div className="container mx-auto flex items-center justify-between gap-2 px-4 py-1 max-[359px]:gap-1 max-[359px]:px-3 sm:gap-4 xl:gap-2 2xl:gap-4">
          {/* Fixed-height logo box so the header never changes size; the shrink on
              scroll is a transform, which costs no layout. */}
          <Link to="/" className="flex h-12 shrink-0 items-center md:h-16 [@media(orientation:landscape)_and_(max-height:500px)]:h-12" aria-label="Rajat Finance - home">
            <span className={`inline-flex h-full items-center origin-left transition-transform duration-base ease-out ${scrolled ? "scale-90" : "scale-100"}`}><BrandLogo size={44} className="hidden md:inline-flex" /><BrandLogo size={36} className="md:hidden" /></span>
          </Link>

          <nav className="hidden items-center xl:flex" aria-label="Main navigation">
            <ul className="flex items-center">
              {megaMenuItems.map((item) => {
                const isCurrent = current === item.label;
                const isOpen = activeMenu === item.label;
                const tone = isCurrent ? "text-secondary" : "text-foreground";
                return (
                  <li
                    key={item.label}
                    className="group/nav relative"
                    onMouseEnter={() => (item.groups ? handleMouseEnter(item.label) : setActiveMenu(null))}
                    onMouseLeave={handleMouseLeave}
                  >
                    <div className={`flex min-h-[48px] items-center whitespace-nowrap rounded-md px-[7px] text-sm font-medium transition-colors hover:bg-muted/50 2xl:px-3.5 ${tone}`}>
                      <Link to={item.href!} aria-current={isCurrent ? "page" : undefined} className="py-3 hover:text-secondary">
                        {navLabel(item.label)}
                      </Link>
                      {item.groups && (
                        <button
                          type="button"
                          ref={(el) => { triggerRefs.current[item.label] = el; }}
                          aria-expanded={isOpen}
                          aria-controls="nav-panel"
                          aria-label={`${navLabel(item.label)} menu`}
                          // A mouse click (detail > 0) just opens - hover got there first.
                          // From the keyboard (detail 0) Enter/Space toggles and moves focus in.
                          onClick={(e) => {
                            if (e.detail > 0) setActiveMenu(item.label);
                            else if (isOpen) setActiveMenu(null);
                            else openWithFocus(item.label);
                          }}
                          onKeyDown={(e) => {
                            if (e.key === "ArrowDown") {
                              e.preventDefault();
                              openWithFocus(item.label);
                            } else if (e.key === "Escape" && activeMenu) {
                              e.preventDefault();
                              setActiveMenu(null);
                            }
                          }}
                          className="-my-1 ml-0.5 rounded p-1 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-secondary"
                        >
                          <ChevronDown className={`h-3.5 w-3.5 transition-transform duration-fast ease-out ${isOpen ? "rotate-180" : ""}`} aria-hidden />
                        </button>
                      )}
                    </div>
                    <span
                      aria-hidden
                      className={`pointer-events-none absolute bottom-1 left-[7px] right-[7px] h-0.5 origin-left rounded-full bg-secondary transition-transform duration-fast ease-out 2xl:left-3.5 2xl:right-3.5 ${
                        isCurrent || isOpen ? "scale-x-100" : "scale-x-0 group-hover/nav:scale-x-100"
                      }`}
                    />
                  </li>
                );
              })}
            </ul>
          </nav>

          <div className="flex items-center gap-2 max-[359px]:gap-1 xl:gap-1.5 2xl:gap-2">
            {/* Display preferences as one quiet group, apart from the actions. */}
            <div className="flex items-center gap-0.5">
              {/* Phones and tablets have it in the tab bar (MobileTabBar). */}
              <button
                type="button"
                onClick={openSiteSearch}
                aria-haspopup="dialog"
                aria-label="Search the site"
                aria-keyshortcuts="Meta+K Control+K"
                className="inline-flex h-9 items-center gap-2 rounded-md px-2 text-sm text-muted-foreground transition-colors hover:bg-muted/60 hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-secondary max-lg:hidden 2xl:mr-1 2xl:w-40 2xl:border 2xl:border-border 2xl:px-3"
              >
                <Search className="h-4 w-4 shrink-0" aria-hidden />
                <span aria-hidden className="hidden 2xl:inline">Search</span>
                <kbd aria-hidden className="ml-auto hidden font-mono text-xs 2xl:inline">⌘K</kbd>
              </button>
              <LanguageSwitcher labelClassName="hidden 2xl:inline" />
              <span className="contents max-sm:hidden"><MotionToggle /></span>
              <span className="contents max-sm:hidden"><ThemeToggle /></span>
            </div>
            {watchlist.length > 0 && (
              <motion.div initial={{ scale: 0 }} animate={{ scale: 1 }} className="relative" title={`My Watchlist (${watchlist.length})`}>
                <Link to="/watchlist" aria-label={`My Watchlist (${watchlist.length} items)`} className="pressable relative inline-flex rounded-md p-2 text-amber-600 transition-colors hover:bg-amber-500/10">
                  <Star className="h-4 w-4 fill-amber-400" aria-hidden="true" />
                  <span className="absolute -right-1 -top-1 flex h-4 w-4 items-center justify-center rounded-full bg-amber-400 text-xs font-bold tabular-nums text-black">{watchlist.length}</span>
                </Link>
              </motion.div>
            )}
            <Button asChild className="hidden bg-secondary font-semibold text-secondary-foreground hover:bg-secondary/90 sm:inline-flex">
              <Link to="/open-account">{t("cta.openAccount")}</Link>
            </Button>
            <button
              type="button"
              className="p-2 text-foreground transition-colors hover:text-secondary xl:hidden"
              onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
              aria-expanded={mobileMenuOpen}
              aria-controls="mobile-menu"
              aria-label={mobileMenuOpen ? "Close menu" : "Open menu"}
            >
              {mobileMenuOpen ? <XIcon className="h-6 w-6" aria-hidden /> : <Menu className="h-6 w-6" aria-hidden />}
            </button>
          </div>
        </div>

        {/* Desktop dropdown, full width under the header. The stable key revives the
            panel if another menu opens during the ~200ms close animation - without
            it, a menu opened mid-close never rendered. */}
        <AnimatePresence>
          {openItem && (
            <div key="nav-panel" onMouseEnter={handleDropdownMouseEnter} onMouseLeave={handleMouseLeave}>
              <div id="nav-panel" data-nav-panel={openItem.label} onKeyDown={onPanelKeyDown}>
                <MegaDropdown item={openItem} onClose={() => setActiveMenu(null)} />
              </div>
            </div>
          )}
        </AnimatePresence>
      </div>

      {/* Mobile menu, over a dimmed page. It overlays rather than pushes: an in-flow
          menu inside the sticky header added its height to the document, and closing
          it on a same-page link pulled the target ~540px up mid-scroll. A child of
          the <header> itself, so top-full is the header's bottom edge and 100% is the
          header's height: the panel ends at the viewport bottom (above any cookie
          dock) and scrolls inside, keeping Open Account in view. */}
      <AnimatePresence>
        {mobileMenuOpen && (
          <motion.div
            key="mobile-menu-backdrop"
            aria-hidden
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.2 }}
            onClick={() => setMobileMenuOpen(false)}
            className="absolute inset-x-0 top-full h-dvh bg-black/50 xl:hidden"
          />
        )}
        {mobileMenuOpen && (
          <motion.div
            key="mobile-menu-panel"
            initial={{ opacity: 0, y: -8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -8 }}
            transition={{ duration: 0.2 }}
            className="absolute inset-x-0 top-full flex max-h-[calc(100dvh-100%-var(--consent-dock-height,0px))] flex-col border-t border-border bg-card xl:hidden"
          >
            <MobileMenu activeLabel={current} navLabel={navLabel} onClose={() => setMobileMenuOpen(false)} />
          </motion.div>
        )}
      </AnimatePresence>
    </header>
  );
};

export default Header;
