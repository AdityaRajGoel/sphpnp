import { useMemo, useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import { usePrefersReducedMotion } from "@/contexts/MotionPreferenceContext";
import { EASE_OUT } from "@/lib/motion";
import { useQuery } from "@tanstack/react-query";
import { Link } from "react-router-dom";
import SectionHeader from "@/components/ui/section-header";
import { getIpos, formatGmp, formatGmpPercent, formatSubscription, gmpPercent, type Ipo } from "@/lib/ipo";
import { subscriptionBarPct } from "@/lib/subscription-bar";

const STATUS: Record<Ipo["status"], { label: string; cls: string }> = {
  open: { label: "Open", cls: "bg-gain text-white dark:text-black" },
  upcoming: { label: "Soon", cls: "bg-[hsl(222_90%_78%)] text-[hsl(222_50%_12%)]" },
  closed: { label: "Closed", cls: "bg-white/15 text-white" },
  listed: { label: "Listed", cls: "bg-white text-[hsl(222_50%_12%)]" },
};
const ORDER: Record<Ipo["status"], number> = { open: 0, upcoming: 1, closed: 2, listed: 3 };

const day = (iso: string | null) =>
  iso ? new Date(`${iso}T00:00:00`).toLocaleDateString("en-IN", { day: "numeric", month: "short" }) : "–";
const band = (ipo: Ipo) =>
  ipo.price_band_max === null ? "–" : ipo.price_band_min && ipo.price_band_min !== ipo.price_band_max ? `₹${ipo.price_band_min}–${ipo.price_band_max}` : `₹${ipo.price_band_max}`;

/**
 * The page's live thing: this week's issues set as a departure board. Each row is a
 * button; the open row (the first issue taking bids, else the fourth) shows its lot,
 * size and subscription, and any other row opens on click. GMP sits in neutral ink,
 * marked unofficial, with the warning below the board linking to the IPO page's notice.
 */
export default function IpoBoard() {
  const { data, isLoading } = useQuery({ queryKey: ["home-ipo-board"], queryFn: () => getIpos(), staleTime: 5 * 60_000 });
  const rows = useMemo(
    () =>
      [...(data ?? [])]
        .sort((a, b) => ORDER[a.status] - ORDER[b.status] || (b.open_date ?? "").localeCompare(a.open_date ?? ""))
        .slice(0, 9),
    [data],
  );
  const firstOpen = rows.findIndex((r) => r.status === "open");
  const [picked, setPicked] = useState<string | null>(null);
  const reduced = usePrefersReducedMotion();
  const openSlug = picked ?? rows[firstOpen >= 0 ? firstOpen : Math.min(3, rows.length - 1)]?.slug ?? null;

  return (
    <section aria-labelledby="ipo-board-h" className="container mx-auto px-4 py-10 md:py-24">
      <SectionHeader
        id="ipo-board-h"
        eyebrow="New listings"
        title="IPOs this week"
        description="An IPO is a company selling shares to the public for the first time. Tap a row for the dates, size and demand."
        className="mb-8"
      />
      <div className="bg-hero surface-hero on-dark p-3 text-white md:p-5">
      <div data-ui className="flex flex-col gap-2" style={{ perspective: 900 }}>
        {isLoading && Array.from({ length: 6 }, (_, i) => <div key={i} className="skeleton h-[72px] rounded-xl bg-white/5" />)}
        {rows.map((ipo, idx) => {
          const open = ipo.slug === openSlug;
          return (
            <motion.div
              key={ipo.slug}
              className={`overflow-hidden rounded-xl transition-colors duration-base ${open ? "bg-[hsl(222_75%_48%)]" : "bg-white/[0.07] hover:bg-white/[0.12]"}`}
              // Like a departure board: each row flips down into place, top to bottom.
              initial={reduced ? false : { rotateX: -80, opacity: 0 }}
              // motion-exempt: departure-board flip on rotateX, which the presets do not cover.
              whileInView={{ rotateX: 0, opacity: 1 }}
              viewport={{ once: true, amount: 0.2 }}
              transition={{ duration: 0.45, delay: reduced ? 0 : idx * 0.06, ease: EASE_OUT }}
              style={{ transformOrigin: "50% 0%" }}
            >
              <button
                type="button"
                aria-expanded={open}
                onClick={() => setPicked(ipo.slug)}
                className="grid w-full grid-cols-[1fr_auto] items-center gap-4 px-4 py-4 text-left transition-transform duration-fast active:scale-[0.995] md:grid-cols-12 md:px-6"
              >
                <span className="min-w-0 md:col-span-5">
                  <span className="block truncate text-[1.25rem] font-semibold leading-tight tracking-[-0.02em] md:text-[1.5rem]">{ipo.name}</span>
                  {/* Overall subscription, log scale (subscription-bar.ts): fills as the row flips in. */}
                  {ipo.subscription_total !== null && ipo.subscription_total > 0 && (
                    <span className="mt-2 flex items-center gap-3">
                      <span aria-hidden className="block h-1.5 w-full max-w-[14rem] overflow-hidden rounded-pill bg-white/15">
                        <motion.span
                          className="block h-full origin-left rounded-pill bg-white/80"
                          style={{ width: `${subscriptionBarPct(ipo.subscription_total)}%` }}
                          initial={reduced ? false : { scaleX: 0 }}
                          // motion-exempt: a data bar filling to its value on scaleX; no preset fills a bar.
                          whileInView={{ scaleX: 1 }}
                          viewport={{ once: true, amount: 0.6 }}
                          transition={{ duration: 0.7, delay: reduced ? 0 : idx * 0.06 + 0.35, ease: EASE_OUT }}
                        />
                      </span>
                      <span className="shrink-0 font-sans text-sm tabular-nums text-white/80">{formatSubscription(ipo.subscription_total)} subscribed</span>
                    </span>
                  )}
                </span>
                <span className="hidden font-sans text-base tabular-nums text-white/80 md:col-span-2 md:block">
                  {day(ipo.open_date)} to {day(ipo.close_date)}
                </span>
                <span className="hidden font-sans text-base tabular-nums md:col-span-2 md:block">{band(ipo)}</span>
                {/* The listing gain once listed, else the GMP, marked unofficial beside the figure. */}
                <span className="hidden font-sans text-base tabular-nums md:col-span-2 md:block">
                  {ipo.status === "listed" && ipo.listing_gain_pct !== null
                    ? `Listed ${ipo.listing_gain_pct >= 0 ? "+" : ""}${ipo.listing_gain_pct.toFixed(1)}%`
                    : ipo.gmp === null ? "GMP –" : <>
                      {`GMP ${formatGmp(ipo.gmp)}${gmpPercent(ipo) === null ? "" : ` (${formatGmpPercent(gmpPercent(ipo))})`}`}
                      <span className="block text-xs">unofficial, not advice</span>
                    </>}
                </span>
                <motion.span
                  key={ipo.status}
                  initial={reduced ? false : { rotateX: 90 }}
                  animate={{ rotateX: 0 }}
                  transition={{ duration: 0.3, delay: reduced ? 0 : idx * 0.06 + 0.25, ease: EASE_OUT }}
                  className={`justify-self-end rounded-pill px-3 py-1 font-sans text-sm font-semibold md:col-span-1 ${STATUS[ipo.status].cls}`}
                >
                  {STATUS[ipo.status].label}
                </motion.span>
              </button>
              <AnimatePresence initial={false}>
              {open && (
                <motion.div
                  key="detail"
                  initial={reduced ? false : { height: 0, opacity: 0 }}
                  animate={{ height: "auto", opacity: 1 }}
                  exit={reduced ? { opacity: 0 } : { height: 0, opacity: 0 }}
                  transition={{ duration: 0.28, ease: EASE_OUT }}
                  className="overflow-hidden"
                >
                <div className="grid gap-x-8 gap-y-2 px-4 pb-6 font-sans text-base md:grid-cols-12 md:px-6">
                  <p className="md:col-span-5">
                    {ipo.board === "sme" ? "SME issue" : "Mainboard issue"}
                    {ipo.issue_size_crore ? `, ₹${ipo.issue_size_crore.toLocaleString("en-IN")} crore` : ""}
                    {ipo.lot_size ? `, ${ipo.lot_size} shares a lot` : ""}. Bids {day(ipo.open_date)} to {day(ipo.close_date)}, price band {band(ipo)}.
                  </p>
                  <p className="md:col-span-5">
                    Subscribed {formatSubscription(ipo.subscription_retail) ?? "–"} by retail, {formatSubscription(ipo.subscription_qib) ?? "–"} by institutions.
                    {ipo.listing_date ? ` Lists ${day(ipo.listing_date)}.` : ""}
                  </p>
                  <Link to={`/ipo/${ipo.slug}`} className="self-start font-semibold underline underline-offset-4 md:col-span-2 md:justify-self-end">
                    Full details
                  </Link>
                </div>
                </motion.div>
              )}
              </AnimatePresence>
            </motion.div>
          );
        })}
      </div>
      <p className="px-3 pt-4 font-sans text-sm text-white/75 md:px-4">
        GMP is an unofficial grey-market figure from third-party sources, not from NSE, BSE or the issuer. Not advice or a recommendation to apply.{" "}
        <Link to="/ipo#gmp-notice" className="font-semibold text-white underline underline-offset-4">Read the GMP note</Link>
        {" · "}
        <Link to="/ipo" className="font-semibold text-white underline underline-offset-4">Every IPO</Link>
      </p>
      </div>
    </section>
  );
}
