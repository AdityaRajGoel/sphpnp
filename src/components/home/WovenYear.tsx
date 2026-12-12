import { useMemo, useState } from "react";
import { motion } from "motion/react";
import { useQuery } from "@tanstack/react-query";
import { indexCloses, shortDate } from "@/lib/market-data";
import { usePrefersReducedMotion } from "@/contexts/MotionPreferenceContext";
import { useIsMobile } from "@/hooks/use-mobile";
import { EASE_OUT } from "@/lib/motion";

const CELL = 24;
const BIG = 1.5; // percent: a day that moved this much is woven in the accent

type Day = { date: string; pct: number };

/**
 * A year of the Nifty 50, woven. Panipat is the City of Weavers; this is the year on a
 * loom: one stitch per session, vertical when the index rose and horizontal when it
 * fell, in blue when it moved 1.5% or more either way. The rows are woven in as the
 * piece comes into view, and pointing at a stitch reads out its day.
 *
 * On a wide screen it is a strip of cloth, 50 sessions to a row (ten weeks); on a phone
 * the rows halve, so each stitch stays large enough to see and to touch.
 */
export default function WovenYear() {
  const reduced = usePrefersReducedMotion();
  const COLS = useIsMobile() ? 25 : 50;
  const { data, isPending } = useQuery({ queryKey: ["home-nifty-closes"], queryFn: () => indexCloses("Nifty 50"), staleTime: 30 * 60_000 });
  const days: Day[] = useMemo(() => {
    const rows = (data ?? []).filter((r): r is { trade_date: string; close: number } => r.close !== null).slice(-251);
    return rows.slice(1).map((r, i) => ({ date: r.trade_date, pct: ((r.close - rows[i].close) / rows[i].close) * 100 }));
  }, [data]);
  const biggest = useMemo(() => days.reduce<Day | null>((m, d) => (!m || Math.abs(d.pct) > Math.abs(m.pct) ? d : m), null), [days]);
  const [focus, setFocus] = useState<Day | null>(null);
  const shown = focus ?? biggest;
  const rose = days.filter((d) => d.pct > 0).length;
  const rows = Math.ceil(days.length / COLS);
  const w = COLS * CELL, h = Math.max(rows, 1) * CELL;

  const line = (d: Day) =>
    `${shortDate(d.date)}: the Nifty 50 ${d.pct >= 0 ? "rose" : "fell"} ${Math.abs(d.pct).toFixed(2)}%`;

  return (
    <figure className="m-0">
      <div className="surface-hero rounded-surface p-4 md:p-8" data-ui>
        {days.length === 0 ? (
          <div className={`aspect-[5/2] w-full bg-white/5 md:aspect-[10/1] ${isPending ? "animate-pulse" : ""}`} />
        ) : (
          <svg
            viewBox={`0 0 ${w} ${h}`}
            className="block h-auto w-full"
            role="img"
            aria-label={`${days.length} sessions of the Nifty 50: ${rose} rose and ${days.length - rose} fell.${biggest ? ` The largest move: ${line(biggest)}.` : ""}`}
            onMouseLeave={() => setFocus(null)}
          >
            {/* The loom: one faint warp thread per column and weft thread per row. */}
            {Array.from({ length: COLS }, (_, c) => (
              <line key={`w${c}`} x1={c * CELL + CELL / 2} y1={0} x2={c * CELL + CELL / 2} y2={h} stroke="#ffffff" strokeOpacity="0.07" strokeWidth="1" />
            ))}
            {Array.from({ length: rows }, (_, r) => (
              <line key={`f${r}`} x1={0} y1={r * CELL + CELL / 2} x2={w} y2={r * CELL + CELL / 2} stroke="#ffffff" strokeOpacity="0.07" strokeWidth="1" />
            ))}
            {days.map((d, i) => {
              const c = i % COLS, r = Math.floor(i / COLS);
              const up = d.pct >= 0;
              const big = Math.abs(d.pct) >= BIG;
              const fill = big ? "#5B83F0" : up ? "#E8EAED" : "#8E959E";
              const long = CELL * 0.84, thick = CELL * 0.3;
              const x = c * CELL + (CELL - (up ? thick : long)) / 2;
              const y = r * CELL + (CELL - (up ? long : thick)) / 2;
              const active = shown?.date === d.date;
              return (
                <motion.rect
                  key={d.date}
                  x={x} y={y} width={up ? thick : long} height={up ? long : thick} rx={thick * 0.4}
                  fill={fill}
                  stroke={active ? "#ffffff" : "none"} strokeWidth="1.5"
                  initial={reduced ? false : { scaleX: up ? 1 : 0, scaleY: up ? 0 : 1, opacity: 0 }}
                  // motion-exempt: each stitch grows along its own axis from the loom, scaleX or scaleY.
                  whileInView={{ scaleX: 1, scaleY: 1, opacity: 1 }}
                  viewport={{ once: true, amount: 0.25 }}
                  transition={{ duration: 0.35, delay: reduced ? 0 : r * 0.07 + c * 0.012, ease: EASE_OUT }}
                  style={{ transformBox: "fill-box", transformOrigin: up ? "50% 100%" : "0% 50%" }}
                  onMouseEnter={() => setFocus(d)}
                >
                  <title>{line(d)}</title>
                </motion.rect>
              );
            })}
          </svg>
        )}
      </div>
      <figcaption className="mt-4 grid gap-2 font-sans text-base md:grid-cols-12">
        <span className="md:col-span-7" aria-live="polite">{shown ? line(shown) : isPending ? "Reading the year…" : "The year's sessions could not be loaded just now."}</span>
        <span className="text-muted-foreground md:col-span-5 md:text-right">
          Vertical stitch: a day it rose. Horizontal: a day it fell. Blue: a move of {BIG}% or more.
        </span>
      </figcaption>
    </figure>
  );
}
