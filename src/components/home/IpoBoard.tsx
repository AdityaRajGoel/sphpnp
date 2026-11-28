import { useMemo, useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import { usePrefersReducedMotion } from "@/contexts/MotionPreferenceContext";
import { EASE_OUT } from "@/lib/motion";
import { useQuery } from "@tanstack/react-query";
import { Link } from "react-router-dom";
import { getIpos, formatSubscription, type Ipo } from "@/lib/ipo";

const STATUS: Record<Ipo["status"], { label: string; cls: string }> = {
  open: { label: "Open", cls: "bg-gain text-white" },
  upcoming: { label: "Soon", cls: "bg-silver text-ink" },
  closed: { label: "Closed", cls: "bg-white/15 text-white" },
  listed: { label: "Listed", cls: "bg-white text-ink" },
};
const ORDER: Record<Ipo["status"], number> = { open: 0, upcoming: 1, closed: 2, listed: 3 };

const day = (iso: string | null) =>
  iso ? new Date(`${iso}T00:00:00`).toLocaleDateString("en-IN", { day: "numeric", month: "short" }) : "–";
const band = (ipo: Ipo) =>
  ipo.price_band_max === null ? "–" : ipo.price_band_min && ipo.price_band_min !== ipo.price_band_max ? `₹${ipo.price_band_min}–${ipo.price_band_max}` : `₹${ipo.price_band_max}`;

/**
 * The page's live thing: this week's issues set as a departure board. Each row is a
 * button; the open row (the first issue taking bids, else the fourth) shows its lot,
 * size and subscription, and any other row opens on click. No GMP: SEBI PR 75/2026.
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
    <section aria-labelledby="ipo-board-h" className="bg-ink py-3 text-white">
      <h2 id="ipo-board-h" className="sr-only">IPOs this week</h2>
      <div data-ui className="flex flex-col gap-1 px-3" style={{ perspective: 900 }}>
        {isLoading && Array.from({ length: 6 }, (_, i) => <div key={i} className="h-[72px] animate-pulse bg-white/5" />)}
        {rows.map((ipo, idx) => {
          const open = ipo.slug === openSlug;
          return (
            <motion.div
              key={ipo.slug}
              className={`transition-colors duration-base ${open ? "bg-secondary" : "bg-[#1C2B4A] hover:bg-[#233456]"}`}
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
                <span className="truncate font-heading text-[1.375rem] leading-tight md:col-span-5 md:text-[1.75rem]">{ipo.name}</span>
                <span className="hidden font-sans text-base tabular-nums text-white/80 md:col-span-2 md:block">
                  {day(ipo.open_date)} to {day(ipo.close_date)}
                </span>
                <span className="hidden font-sans text-base tabular-nums md:col-span-2 md:block">{band(ipo)}</span>
                {/* Issue size, or the listing gain once listed: no GMP column (SEBI PR 75/2026). */}
                <span className="hidden font-sans text-base tabular-nums md:col-span-2 md:block">
                  {ipo.status === "listed" && ipo.listing_gain_pct !== null
                    ? `Listed ${ipo.listing_gain_pct >= 0 ? "+" : ""}${ipo.listing_gain_pct.toFixed(1)}%`
                    : ipo.size}
                </span>
                <motion.span
                  key={ipo.status}
                  initial={reduced ? false : { rotateX: 90 }}
                  animate={{ rotateX: 0 }}
                  transition={{ duration: 0.3, delay: reduced ? 0 : idx * 0.06 + 0.25, ease: EASE_OUT }}
                  className={`justify-self-end px-3 py-1.5 font-sans text-sm font-semibold md:col-span-1 ${STATUS[ipo.status].cls}`}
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
      <p className="px-6 pt-4 font-sans text-sm text-white/75">
        GMP is not published before listing, following SEBI's advisory of 23 Nov 2026. Not a recommendation to apply.{" "}
        <Link to="/ipo" className="font-semibold text-white underline underline-offset-4">Every IPO</Link>
      </p>
    </section>
  );
}
