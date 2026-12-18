import { useMemo, useRef, useState } from "react";
import type { CSSProperties } from "react";
import { useScrollScrub } from "@/hooks/use-scroll-scrub";
import { useQuery } from "@tanstack/react-query";
import { indexCloses, shortDate } from "@/lib/market-data";
import { useIsMobile } from "@/hooks/use-mobile";

const CELL = 24;
const BIG = 1.5; // percent: a day that moved this much is woven in the accent
/** How sharply a stitch grows once the scroll reaches it: 1/RAMP of the piece's scroll range. */
const RAMP = 10;
/** --weave value that shows every stitch: the default, so the cloth is whole wherever the scrub does not run. */
const WOVEN = 1 + 1 / RAMP;

type Day = { date: string; pct: number };

/**
 * A year of the Nifty 50, woven. Panipat is the City of Weavers; this is the year on a
 * loom: one stitch per session, vertical when the index rose and horizontal when it
 * fell, in blue when it moved 1.5% or more either way. The rows are woven in by the
 * scroll itself (scrubbed: scrolling back unpicks them), and pointing at a stitch reads
 * out its day.
 *
 * GSAP ScrollTrigger (loaded only as the section nears the screen) scrubs one CSS
 * variable, --weave, on the frame; each stitch computes its own growth from it in CSS
 * with clamp(), so a frame costs one style write, not 250 animated values. A browser
 * without CSS clamp() in transforms drops the declaration and shows the finished cloth;
 * reduced motion, Data Saver and low-end devices never start the scrub (use-scroll-scrub).
 *
 * On a wide screen it is a strip of cloth, 50 sessions to a row (ten weeks); on a phone
 * the rows halve, so each stitch stays large enough to see and to touch.
 */
export default function WovenYear() {
  const COLS = useIsMobile() ? 25 : 50;
  const frameRef = useRef<HTMLDivElement>(null);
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
  useScrollScrub(
    frameRef,
    ({ gsap }, frame) => {
      gsap.fromTo(frame, { "--weave": 0 }, {
        "--weave": WOVEN,
        ease: "none",
        scrollTrigger: { trigger: frame, start: "top 90%", end: "bottom 55%", scrub: 0.6 },
      });
    },
    days.length > 0,
  );
  const w = COLS * CELL, h = Math.max(rows, 1) * CELL;

  const line = (d: Day) =>
    `${shortDate(d.date)}: the Nifty 50 ${d.pct >= 0 ? "rose" : "fell"} ${Math.abs(d.pct).toFixed(2)}%`;

  return (
    <figure className="m-0">
      <div ref={frameRef} className="surface-hero rounded-surface p-4 md:p-8" data-ui style={{ "--weave": WOVEN } as CSSProperties}>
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
              // Where this stitch sits in the weaving order, 0 (first) to 1 (last).
              const at = (r + c / COLS) / Math.max(rows, 1);
              const grow = `clamp(0, calc((var(--weave) - ${at.toFixed(4)}) * ${RAMP}), 1)`;
              return (
                <rect
                  key={d.date}
                  x={x} y={y} width={up ? thick : long} height={up ? long : thick} rx={thick * 0.4}
                  fill={fill}
                  stroke={active ? "#ffffff" : "none"} strokeWidth="1.5"
                  // motion-exempt: each stitch grows along its own axis from the loom, scaleX or scaleY.
                  style={{ transformBox: "fill-box", transformOrigin: up ? "50% 100%" : "0% 50%", transform: up ? `scaleY(${grow})` : `scaleX(${grow})`, opacity: grow }}
                  onMouseEnter={() => setFocus(d)}
                >
                  <title>{line(d)}</title>
                </rect>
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
