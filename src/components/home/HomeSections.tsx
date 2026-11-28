import { useEffect, useState } from "react";
import { motion } from "motion/react";
import { usePrefersReducedMotion } from "@/contexts/MotionPreferenceContext";
import { EASE_OUT, revealItem } from "@/lib/motion";
import WovenYear from "@/components/home/WovenYear";
import { useQuery } from "@tanstack/react-query";
import { Link } from "react-router-dom";
import { latestIndexValuations, indexCloses, shortDate } from "@/lib/market-data";
import { GOOGLE_REVIEWS_SNAPSHOT } from "@/data/googleReviewsSnapshot";
import { AP_DISCLOSURE, BRAND } from "@/config/brand";

const fmt = (v: number | null | undefined, d = 2) =>
  v === null || v === undefined ? "–" : v.toLocaleString("en-IN", { minimumFractionDigits: d, maximumFractionDigits: d });

/** One year of closes as a line, drawn to the panel's width. */
function YearLine({ closes }: { closes: number[] }) {
  const reduced = usePrefersReducedMotion();
  if (closes.length < 2) return <div className="h-24 bg-silver-light" />;
  const min = Math.min(...closes), max = Math.max(...closes);
  const pts = closes.map((c, i) => `${((i / (closes.length - 1)) * 100).toFixed(2)},${(100 - ((c - min) / (max - min || 1)) * 100).toFixed(2)}`).join(" ");
  return (
    <svg viewBox="0 0 100 100" preserveAspectRatio="none" className="h-24 w-full text-foreground" aria-hidden>
      <motion.polyline
        points={pts} fill="none" stroke="currentColor" strokeWidth="1.2" vectorEffect="non-scaling-stroke"
        initial={reduced ? false : { pathLength: 0 }}
        // motion-exempt: SVG pathLength draw, which has no preset equivalent.
        whileInView={{ pathLength: 1 }}
        viewport={{ once: true, amount: 0.6 }}
        transition={{ duration: 1.4, ease: EASE_OUT }}
      />
    </svg>
  );
}

const NOTES_LEFT = [
  { t: "The close", d: "Last traded level and the day's move, from NSE's end-of-day file." },
  { t: "A year of closes", d: "Every session's close, so a fall reads against the whole year." },
  { t: "Fifty companies", d: "Each constituent links to its own page with results and ratios." },
];
const NOTES_RIGHT = [
  { t: "Price to earnings", d: "The index's P/E as NSE Indices publishes it each evening." },
  { t: "Book and yield", d: "Price to book and dividend yield, next to the P/E." },
  { t: "Its own history", d: "Where today's valuation sits in its range since 2000." },
];

/** Features: the Nifty 50 page shown whole, with the parts it holds named in the margins. */
export function IndexPanel() {
  const vals = useQuery({ queryKey: ["home-index-vals"], queryFn: latestIndexValuations, staleTime: 5 * 60_000 });
  const closes = useQuery({ queryKey: ["home-nifty-closes"], queryFn: () => indexCloses("Nifty 50"), staleTime: 30 * 60_000 });
  const n = vals.data?.find((r) => r.index_name.toUpperCase() === "NIFTY 50");
  const series = (closes.data ?? []).slice(-250).map((r) => r.close).filter((c): c is number => c !== null);
  const Note = ({ t, d, align, i }: { t: string; d: string; align: "left" | "right"; i: number }) => (
    <motion.li className={align === "left" ? "md:text-right" : ""} {...revealItem(i)}>
      <p className="font-sans text-lg font-medium text-foreground">{t}</p>
      <p className="mt-1 font-sans text-base text-muted-foreground">{d}</p>
    </motion.li>
  );
  return (
    <section aria-labelledby="index-panel-h" className="container mx-auto px-4 py-28 md:py-40">
      <div className="grid gap-12 md:grid-cols-12 md:gap-8">
        <div className="md:col-span-4">
          <motion.h2 id="index-panel-h" className="font-heading text-[2.25rem] leading-tight md:text-right md:text-[2.75rem]" {...revealItem(0)}>One index, read in full</motion.h2>
          <ul className="mt-10 space-y-10">{NOTES_LEFT.map((x, i) => <Note key={x.t} {...x} align="left" i={i + 1} />)}</ul>
        </div>
        <Link to="/indices/nifty-50" data-ui className="block bg-card border border-border/60 p-6 transition-colors hover:bg-muted/80 md:col-span-4">
          <p className="font-heading text-[1.75rem]">Nifty 50</p>
          <p className="mt-2 font-sans text-[2.5rem] font-semibold leading-none tabular-nums">{fmt(n?.close)}</p>
          <p className={`mt-2 font-sans text-base tabular-nums ${n?.change_pct == null ? "" : n.change_pct >= 0 ? "text-gain" : "text-destructive"}`}>
            {n?.change_pct == null ? "–" : `${n.change_pct >= 0 ? "+" : ""}${fmt(n.change_pct)}% on ${shortDate(n.trade_date)}`}
          </p>
          <div className="mt-6"><YearLine closes={series} /></div>
          <dl className="mt-6 grid grid-cols-3 gap-4 font-sans tabular-nums">
            <div><dt className="text-sm text-muted-foreground">P/E</dt><dd className="text-xl font-semibold">{fmt(n?.pe, 1)}</dd></div>
            <div><dt className="text-sm text-muted-foreground">P/B</dt><dd className="text-xl font-semibold">{fmt(n?.pb, 1)}</dd></div>
            <div><dt className="text-sm text-muted-foreground">Yield</dt><dd className="text-xl font-semibold">{n?.div_yield == null ? "–" : `${fmt(n.div_yield)}%`}</dd></div>
          </dl>
          <p className="mt-6 font-sans text-base font-semibold text-secondary">Open the Nifty 50 page</p>
        </Link>
        <ul className="space-y-10 md:col-span-4 md:pt-24">{NOTES_RIGHT.map((x, i) => <Note key={x.t} {...x} align="right" i={i + 2} />)}</ul>
      </div>
    </section>
  );
}

const SESSIONS = [
  { kind: "NSE equity", what: "Pre-open", when: "09:00 to 09:08" },
  { kind: "", what: "Normal trading", when: "09:15 to 15:30" },
  { kind: "", what: "Closing session", when: "15:40 to 16:00" },
  { kind: "NSE F&O", what: "Futures and options", when: "09:15 to 15:30" },
  { kind: "Currency", what: "Rupee derivatives", when: "09:00 to 17:00" },
  { kind: "MCX", what: "Commodity futures", when: "09:00 to 23:30, 23:55 in the US winter" },
  { kind: "Our office", what: "Monday to Friday", when: "09:00 to 18:00" },
  { kind: "", what: "Saturday", when: "09:00 to 16:00" },
];

/** Minutes since midnight in India, and the weekday (0 = Sunday). */
const istNow = () => {
  const parts = new Intl.DateTimeFormat("en-GB", { timeZone: "Asia/Kolkata", hour: "2-digit", minute: "2-digit", weekday: "short", hourCycle: "h23" }).formatToParts(new Date());
  const get = (t: string) => parts.find((p) => p.type === t)?.value ?? "";
  const wd = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].indexOf(get("weekday"));
  return { mins: Number(get("hour")) * 60 + Number(get("minute")), wd };
};

/** Whether NSE's normal session is running this minute (weekends only; holidays are on /holidays). */
function MarketClock() {
  // Read on the client only: the page is prerendered, and a clock baked in at build time would be wrong.
  const [now, setNow] = useState<ReturnType<typeof istNow> | null>(null);
  useEffect(() => {
    setNow(istNow());
    const t = window.setInterval(() => setNow(istNow()), 60_000);
    return () => window.clearInterval(t);
  }, []);
  if (!now) return <div className="mb-12 md:col-span-4 md:mb-0" />;
  const { mins, wd } = now;
  const weekday = wd >= 1 && wd <= 5;
  const open = weekday && mins >= 555 && mins < 930;
  const pre = weekday && mins >= 540 && mins < 548;
  const line = open
    ? `NSE is trading now. The session closes at 15:30, in ${Math.floor((930 - mins) / 60)} h ${(930 - mins) % 60} min.`
    : pre
      ? "NSE is in its pre-open call auction; trading starts at 09:15."
      : weekday && mins < 540
        ? "NSE opens today at 09:15, after the pre-open at 09:00."
        : "NSE is closed now. It next opens at 09:15 on the next trading day.";
  return (
    <div className="mb-12 md:col-span-4 md:mb-0">
      <p className={`inline-block px-3 py-1.5 font-sans text-sm font-semibold ${open ? "bg-gain text-white" : "bg-muted text-muted-foreground border border-border/40"}`}>{open ? "Open" : "Closed"}</p>
      <p className="mt-4 max-w-[28ch] font-heading text-[1.75rem] leading-tight">{line}</p>
    </div>
  );
}

/** List: the hours a visitor plans around, the exchange's and the office's, in one table. */
export function HoursTable() {
  return (
    <section aria-labelledby="hours-h" className="container mx-auto px-4 pb-28 md:pb-40">
      <motion.h2 id="hours-h" className="font-heading text-[clamp(2.5rem,4.5vw,4.25rem)] leading-[0.98] md:indent-[3vw]" {...revealItem(0)}>
        When the market is open, and when we are
      </motion.h2>
      <div className="mt-16 grid md:grid-cols-12">
        <MarketClock />
        <p className="hidden pt-1 font-sans text-sm text-muted-foreground md:col-span-1 md:col-start-6 md:block">Hours, IST</p>
        <table className="w-full font-sans text-base tabular-nums md:col-span-6 md:col-start-7">
          <caption className="sr-only">Trading sessions and office hours, Indian Standard Time</caption>
          <tbody>
            {SESSIONS.map((s, i) => (
              <tr key={`${s.kind}${s.what}`} className={s.kind && i > 0 ? "border-t-[28px] border-transparent" : ""}>
                <th scope="row" className="w-[30%] py-2 pr-4 text-left font-normal text-muted-foreground">{s.kind}</th>
                <td className="py-2 pr-4">{s.what}</td>
                <td className="py-2 text-right">{s.when}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="mt-10 font-sans text-base md:ml-[50%]">
        <Link to="/holidays" className="font-semibold text-secondary underline-offset-4 hover:underline">Trading holidays and expiry dates</Link>
      </p>
    </section>
  );
}

/** How it works: what you send, and what comes back. */
export function AccountSteps() {
  return (
    <section aria-labelledby="steps-h" className="bg-silver-light dark:bg-card/40 py-28 md:py-40">
      <div className="container mx-auto px-4">
        <div className="max-w-[560px] md:ml-[25%]">
          <h2 id="steps-h" className="font-heading text-[2.25rem] leading-tight">Opening an account</h2>
          <div className="mt-14 space-y-20">
            <div>
              <p className="font-sans text-xl font-medium">First, send your name and number.</p>
              <div className="mt-4 bg-card border border-border/60 p-5 font-sans text-base" data-ui>
                <p className="text-sm text-muted-foreground">Name</p>
                <p className="mt-1 bg-muted px-3 py-2">Your full name, as on your PAN</p>
                <p className="mt-4 text-sm text-muted-foreground">Mobile</p>
                <p className="mt-1 bg-muted px-3 py-2 tabular-nums">98xxx xxxxx</p>
              </div>
              <p className="mt-6 pl-14 font-sans text-base">We call you back, usually within a working day, and tell you what to keep ready.</p>
            </div>
            <div>
              <p className="font-sans text-xl font-medium">Then finish KYC, online or at the office.</p>
              <ul className="mt-4 space-y-2 bg-card border border-border/60 p-5 font-sans text-base" data-ui>
                <li>PAN card</li>
                <li>Aadhaar linked to your mobile</li>
                <li>A cancelled cheque or a bank statement</li>
                <li>Your signature on white paper</li>
              </ul>
              <p className="mt-6 pl-14 font-sans text-base">Most accounts finish with Aadhaar e-KYC in one sitting. Bring the papers to Palika Bazaar if you would rather do it in person.</p>
            </div>
            <div>
              <p className="font-sans text-xl font-medium">Then you trade.</p>
              <p className="mt-4 bg-card border border-border/60 p-5 font-sans text-base md:w-[760px] md:max-w-[calc(100vw-25vw-2rem)]" data-ui>
                Your trading and demat account is opened with, and held by, {AP_DISCLOSURE.brokerName} You log in to its apps; we help with the
                first login, the forms that come later, and any request you would rather make by phone.
              </p>
            </div>
          </div>
          <Link to="/open-account" className="mt-14 inline-flex min-h-[52px] items-center bg-secondary px-6 font-sans text-base font-semibold text-secondary-foreground hover:bg-secondary/90">
            Send your details
          </Link>
        </div>
      </div>
    </section>
  );
}

/** Testimonial: one real review from the office's Google profile, quoted verbatim. */
export function ReviewBlock() {
  const r = [...GOOGLE_REVIEWS_SNAPSHOT.reviews].sort((a, b) => b.content.length - a.content.length)[0];
  if (!r) return null;
  return (
    <section aria-label="A client review" className="grid md:min-h-[52svh] md:grid-cols-12">
      <div className="order-2 flex items-end bg-ink p-8 text-white md:order-1 md:col-span-5">
        <p className="font-sans">
          <span className="block text-xl font-medium">{r.name}</span>
          <span className="block text-base text-white/75">Google review, {r.time}</span>
        </p>
      </div>
      <figure className="order-1 bg-silver dark:bg-card border border-transparent dark:border-border/60 p-8 md:order-2 md:col-span-7 md:p-12">
        <motion.blockquote {...revealItem(0)} className="max-w-[30ch] font-heading text-[1.5rem] leading-[1.2] text-ink dark:text-foreground md:text-[2rem]" style={{ textIndent: "-0.4em" }}>
          “{r.content}”
        </motion.blockquote>
        <figcaption className="mt-8 font-sans text-base text-ink dark:text-foreground/90">
          Rated {GOOGLE_REVIEWS_SNAPSHOT.rating.toFixed(1)} from {GOOGLE_REVIEWS_SNAPSHOT.totalReviews} reviews on Google, as of {shortDate(GOOGLE_REVIEWS_SNAPSHOT.capturedOn)}.{" "}
          <a href={GOOGLE_REVIEWS_SNAPSHOT.mapsUrl} target="_blank" rel="noopener noreferrer" className="font-semibold underline underline-offset-4">Read them</a>
        </figcaption>
      </figure>
    </section>
  );
}

const FAQS = [
  { q: "Is Rajat Finance a stockbroker?", a: `No. Rajat Finance is an Authorised Person of ${AP_DISCLOSURE.brokerName}, a SEBI-registered stockbroker. Your account is opened with and held by the stockbroker; we open it with you and help you run it.` },
  { q: "Do you give stock tips?", a: "No. The site shows market data, screens and model output for information. Rajat Finance is not registered as a Research Analyst or an Investment Adviser, and does not tell anyone what to buy or sell." },
  { q: "Is the research here free?", a: "Yes, every page, without an account. Signing in only saves your watchlist, portfolio and IPO alerts." },
  { q: "Where does the data come from?", a: "NSE and BSE end-of-day files and live quotes, NSE Indices for valuations, AMFI for mutual fund NAVs, SEBI for offer documents, and each issue's own published details for IPOs." },
  { q: "Where is the office?", a: `${BRAND.address.street}, ${BRAND.address.locality} ${BRAND.address.postalCode}. Call ${BRAND.phones.map((p) => p.display).join(", ")}.` },
];

/** FAQ: questions large, answers beside them, all open. */
export function HomeFaq() {
  return (
    <section aria-labelledby="faq-h" className="container mx-auto px-4 py-28 md:py-40">
      <div className="grid gap-y-20">
        <h2 id="faq-h" className="font-heading text-[clamp(1.625rem,2.6vw,2.5rem)] leading-[1.1] text-muted-foreground md:w-1/2">Questions</h2>
        {FAQS.map((f) => (
          <motion.div key={f.q} className="grid gap-4 md:grid-cols-12" {...revealItem(0)}>
            <h3 className="font-heading text-[clamp(1.625rem,2.6vw,2.5rem)] font-medium leading-[1.1] md:col-span-6">{f.q}</h3>
            <p className="max-w-[40ch] font-sans text-lg leading-relaxed md:col-span-5 md:col-start-8">{f.a}</p>
          </motion.div>
        ))}
      </div>
    </section>
  );
}

/** CTA: the hero's line answered, on an inverted field. */
export function ClosingCall() {
  return (
    <section aria-labelledby="close-h" className="flex min-h-[70svh] flex-col justify-between bg-ink px-4 py-16 text-white md:px-8">
      <h2 id="close-h" className="font-heading text-[clamp(3rem,10vw,9rem)] leading-[0.92]">
        {["Read it here.", "Open it with us."].map((l, i) => (
          <span key={l} className="block overflow-hidden pb-[0.08em]">
            <motion.span
              className="block"
              initial={{ y: "105%" }}
              // motion-exempt: each line rises out of its own mask, a full line of travel.
              whileInView={{ y: "0%" }}
              viewport={{ once: true, amount: 0.6 }}
              transition={{ duration: 0.8, delay: i * 0.12, ease: EASE_OUT }}
            >
              {l}
            </motion.span>
          </span>
        ))}
      </h2>
      <div className="mt-16 flex flex-col gap-6 md:flex-row md:items-end md:justify-between">
        <p className="max-w-[40ch] font-sans text-xl">Every page on this site stays free. When you want an account, our Panipat office opens it with you.</p>
        <Link to="/open-account" className="inline-flex min-h-[56px] items-center justify-center bg-secondary px-8 font-sans text-lg font-semibold text-white hover:bg-secondary/90">
          Open an account
        </Link>
      </div>
    </section>
  );
}

/** A year of the Nifty on a loom: Panipat's trade, used to read the market's rhythm. */
export function WovenYearSection() {
  return (
    <section aria-labelledby="woven-h" className="container mx-auto px-4 pb-28 md:pb-40">
      <div className="grid gap-8 md:grid-cols-12">
        <motion.h2 id="woven-h" className="font-heading text-[clamp(2.25rem,3.6vw,3.25rem)] leading-[1.02] md:col-span-4" {...revealItem(0)}>
          A year of the Nifty, woven
        </motion.h2>
        <motion.p className="max-w-[46ch] font-sans text-lg leading-relaxed md:col-span-6 md:col-start-6" {...revealItem(1)}>
          Panipat is known as the City of Weavers. Here are the Nifty 50&apos;s last 250 sessions on a loom, one stitch a day, so the
          year&apos;s rhythm reads at a glance: long runs, the clusters of falling days, and the few sessions that moved it most.
        </motion.p>
      </div>
      <motion.div className="mt-12" {...revealItem(2)}>
        <WovenYear />
      </motion.div>
    </section>
  );
}
