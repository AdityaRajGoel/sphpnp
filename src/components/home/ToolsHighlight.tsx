import { Link } from "react-router-dom";
import { motion } from "motion/react";
import { revealItem } from "@/lib/motion";
import SectionHeader from "@/components/ui/section-header";
import { useStagger } from "@/components/ui/stagger";
import { ScreenerArt, ResearchArt } from "@/components/home/HomeArt";
import { AutoTerm } from "@/components/ui/term";

/** Ids from lib/screener-scans; the chip text says what each one filters on. */
const SCANS = [
  { id: "value_buy", label: "P/E under 15, over ₹5,000 cr" },
  { id: "growth", label: "Sales and profit up 20%+" },
  { id: "quality", label: "ROE over 15%, low debt" },
  { id: "52w_high", label: "Near a 52-week high" },
  { id: "volume_spike", label: "Volume spike" },
];
const FILTERS = [
  { t: "Valuation", d: "P/E, P/B, EV to sales, dividend yield" },
  { t: "Growth", d: "Sales and profit, year on year and over 3 years" },
  { t: "Returns", d: "1 month to 1 year, drawdown, beta" },
  { t: "Technicals", d: "Moving averages, RSI, MACD, ADX, delivery" },
];
const AI_STOCKS = [
  { symbol: "RELIANCE", name: "Reliance Industries" },
  { symbol: "HDFCBANK", name: "HDFC Bank" },
  { symbol: "TCS", name: "TCS" },
  { symbol: "INFY", name: "Infosys" },
  { symbol: "ICICIBANK", name: "ICICI Bank" },
];

const chip =
  "inline-flex min-h-11 items-center rounded-pill border border-border bg-background px-4 font-sans text-sm text-foreground transition-colors hover:border-secondary hover:text-secondary md:min-h-9";
const cta =
  "pressable mt-8 inline-flex min-h-[52px] items-center self-start rounded-lg bg-secondary px-6 font-sans text-base font-semibold text-secondary-foreground hover:bg-secondary/90";

/** Home, under the masthead: the two tools a visitor can use straight away, the screener and AI research. */
export default function ToolsHighlight() {
  const stagger = useStagger();
  return (
    <section aria-labelledby="tools-h" className="container mx-auto px-4 pt-12 md:pt-28">
      <SectionHeader id="tools-h" eyebrow="Free tools" title="Two tools to start with" description="Find stocks that match your own rules, or ask an AI to explain one in plain words." />
      <div className="mt-8 grid gap-5 lg:grid-cols-2">
        <motion.article aria-labelledby="tool-screener-h" data-ui className="flex flex-col surface rounded-surface border bg-card p-6 md:p-8" {...revealItem(1)}>
          <div className="max-md:hidden"><ScreenerArt /></div>
          <h3 id="tool-screener-h" className="mt-6 max-md:mt-0 font-heading text-[1.75rem] leading-tight">Stock screener</h3>
          <p className="mt-3 max-w-[48ch] font-sans text-lg leading-relaxed">
            Over 2,000 NSE stocks with more than sixty metrics each. Set the limits you care about, or start from a ready-made scan.
          </p>
          <dl className="mt-6 grid gap-x-6 gap-y-4 font-sans sm:grid-cols-2 max-md:hidden">
            {FILTERS.map((f) => (
              <div key={f.t}>
                <dt className="text-base font-medium"><AutoTerm>{f.t}</AutoTerm></dt>
                <dd className="mt-0.5 text-sm text-muted-foreground">{f.d}</dd>
              </div>
            ))}
          </dl>
          <p className="mt-8 font-sans text-sm text-muted-foreground" id="tool-scans-l">Quick scans</p>
          <motion.ul aria-labelledby="tool-scans-l" className="mt-2 flex flex-wrap gap-2" {...stagger.parent}>
            {SCANS.map((s) => (
              <motion.li key={s.id} {...stagger.child}>
                <Link to={`/screener?scan=${s.id}`} className={chip}>{s.label}</Link>
              </motion.li>
            ))}
          </motion.ul>
          <Link to="/screener" className={cta}>Open the screener</Link>
        </motion.article>

        <motion.article aria-labelledby="tool-ai-h" data-ui className="flex flex-col surface rounded-surface border bg-card p-6 md:p-8" {...revealItem(2)}>
          <div className="max-md:hidden"><ResearchArt /></div>
          <h3 id="tool-ai-h" className="mt-6 max-md:mt-0 font-heading text-[1.75rem] leading-tight">AI stock research</h3>
          <p className="mt-3 max-w-[48ch] font-sans text-lg leading-relaxed">
            Pick a stock and get a research summary from its prices, results and recent news in seconds. Then ask follow-up questions in plain words.
          </p>
          <ol className="mt-6 space-y-3 font-sans text-base">
            <li className="flex gap-3"><span className="tabular-nums text-muted-foreground">1</span>Open any stock&apos;s page and choose AI analysis</li>
            <li className="flex gap-3"><span className="tabular-nums text-muted-foreground">2</span>Read the summary of its prices, results and news</li>
            <li className="flex gap-3"><span className="tabular-nums text-muted-foreground">3</span>Ask what you still want to know</li>
          </ol>
          <p className="mt-8 font-sans text-sm text-muted-foreground" id="tool-ai-l">Try it on</p>
          <ul aria-labelledby="tool-ai-l" className="mt-2 flex flex-wrap gap-2">
            {AI_STOCKS.map((s) => (
              <li key={s.symbol}>
                <Link to={`/stock/${s.symbol}?ai=1`} className={chip} aria-label={`AI research on ${s.name}`}>{s.name}</Link>
              </li>
            ))}
          </ul>
          <p className="mt-8 font-sans text-sm text-muted-foreground">
            Information only, not investment advice. Rajat Finance is not a SEBI-registered Research Analyst or Investment Adviser.
          </p>
        </motion.article>
      </div>
    </section>
  );
}
