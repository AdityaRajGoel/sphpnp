import { useQuery } from "@tanstack/react-query";
import TrendChart from "@/components/economy/TrendChart";
import { SectionHeading } from "@/components/markets/chart-kit";
import { Card } from "@/components/ui/card";
import { getUsDebt, type Compared, type UsDebtFacts } from "@/lib/us-debt";
import { plain, signed } from "@/lib/world-instruments";

const DAY = 24 * 60 * 60_000;
const TOP = 10;
const INDIA = "India";
/** The Treasury's spelling, where a reader would write it another way. */
const NAMES: Record<string, string> = { "China, Mainland": "China", "Korea, South": "South Korea" };
const dayLabel = (iso: string) => new Date(`${iso}T00:00:00Z`).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });
const monthLabel = (iso: string) => new Date(`${iso.slice(0, 7)}-01T00:00:00Z`).toLocaleDateString("en-IN", { month: "short", year: "numeric", timeZone: "UTC" });
/** Billions of dollars as a reader says them: "$40.83 trillion", "$222.6 billion". */
const money = (billions: number, digits = 2) => (Math.abs(billions) >= 1000 ? `$${(billions / 1000).toFixed(digits)} trillion` : `$${billions.toFixed(1)} billion`);
const change = (now: number, before: number | null) => (before ? ((now - before) / before) * 100 : null);

function Figure({ label, value, note }: { label: string; value: string; note: string }) {
  return (
    <div className="flex items-baseline justify-between gap-4 py-2.5">
      <dt>{label}<span className="block text-xs text-muted-foreground">{note}</span></dt>
      <dd className="shrink-0 text-right font-medium tabular-nums">{value}</dd>
    </div>
  );
}

const yearOn = (f: Compared) => (f.yearAgo === null ? "" : `, ${signed(change(f.value, f.yearAgo))} in a year`);

function Figures({ facts }: { facts: UsDebtFacts }) {
  const india = facts.holders.find((h) => h.country === INDIA);
  return (
    <Card className="px-4 py-1.5 sm:px-5 lg:self-start">
      <dl className="divide-y text-sm">
        <Figure label="Total debt" value={money(facts.debt.value)} note={`${dayLabel(facts.debt.period)}${yearOn(facts.debt)}`} />
        {facts.interest && <Figure label="Interest over twelve months" value={money(facts.interest.value)} note={`To ${monthLabel(facts.interest.period)}${yearOn(facts.interest)}`} />}
        {facts.rate && <Figure label="Average interest rate on it" value={plain(facts.rate.value, "%", 2)} note={`${monthLabel(facts.rate.period)}${facts.rate.yearAgo === null ? "" : `, ${plain(facts.rate.yearAgo, "%", 2)} a year before`}`} />}
        {facts.foreign && <Figure label="Held outside the US" value={money(facts.foreign.value)} note={monthLabel(facts.foreign.period)} />}
        {india && facts.foreign && <Figure label="Held in India" value={money(india.value)} note={`${monthLabel(facts.foreign.period)}${yearOn({ ...india, period: facts.foreign.period })}`} />}
      </dl>
    </Card>
  );
}

function Holders({ facts }: { facts: UsDebtFacts }) {
  const { foreign, holders } = facts;
  if (!foreign || holders.length === 0) return null;
  const ranked = holders.map((h, i) => ({ ...h, rank: i + 1 }));
  const rows = ranked.filter((h) => h.rank <= TOP || h.country === INDIA);
  return (
    <>
      <h3 id="us-debt-holders" className="mt-8 scroll-mt-28 text-base font-semibold">Who holds it abroad</h3>
      <Card className="mt-3 overflow-hidden p-0">
        <table className="w-full text-sm">
          <caption className="sr-only">Foreign holders of US government bonds, {monthLabel(foreign.period)}</caption>
          <thead className="bg-muted/40 text-muted-foreground">
            <tr>
              <th scope="col" className="px-3 py-2.5 text-left font-medium sm:px-4">Country</th>
              <th scope="col" className="px-2 py-2.5 text-right font-medium max-sm:px-1.5">$ billion</th>
              <th scope="col" className="px-2 py-2.5 text-right font-medium max-sm:px-1.5">In a year</th>
              <th scope="col" className="px-3 py-2.5 text-right font-medium sm:px-4">Share</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((h) => (
              <tr key={h.country} className={h.country === INDIA ? "border-t bg-muted/40 font-medium" : "border-t"}>
                <th scope="row" className={`px-3 py-2 text-left sm:px-4 ${h.country === INDIA ? "font-medium" : "font-normal"}`}>
                  <span className="flex gap-2 max-sm:gap-1.5"><span className="w-5 shrink-0 text-right tabular-nums text-muted-foreground max-[359px]:hidden">{h.rank}</span>{NAMES[h.country] ?? h.country}</span>
                </th>
                <td className="px-2 py-2 text-right tabular-nums max-sm:px-1.5">{h.value.toLocaleString("en-US", { minimumFractionDigits: 1 })}</td>
                <td className="px-2 py-2 text-right tabular-nums max-sm:px-1.5">{signed(change(h.value, h.yearAgo))}</td>
                <td className="px-3 py-2 text-right tabular-nums sm:px-4">{plain((h.value / foreign.value) * 100, "%", 1)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </Card>
      <p className="mt-2 text-xs text-muted-foreground">{monthLabel(foreign.period)}. Share is of all bonds held outside the US. A bond counts where it is kept, so countries that look after other people's bonds, such as Belgium and the Cayman Islands, rank high.</p>
    </>
  );
}

/** What the US government owes, what that costs, and who abroad holds the bonds. Renders nothing until the figures are stored. */
export default function UsDebt() {
  const { data: facts } = useQuery({ queryKey: ["us-debt"], queryFn: getUsDebt, staleTime: DAY });
  if (!facts) return null;
  return (
    <section aria-labelledby="us-debt" className="mt-12 scroll-mt-28">
      <SectionHeading id="us-debt" title="What the US government owes" subtitle="Central banks, India's among them, keep part of their reserves in its bonds." />
      <div className="mt-4 grid gap-5 lg:grid-cols-[1fr_1.4fr] [&>*]:min-w-0">
        <Figures facts={facts} />
        {facts.trend.length > 12 && (
          <Card className="p-4 sm:p-5">
            <p className="text-xs text-muted-foreground">Total debt at each month's end, in trillions of dollars</p>
            <div className="mt-3">
              <TrendChart
                data={facts.trend.map((p) => ({ x: p.period, debt: p.value / 1000 }))}
                series={[{ key: "debt", name: "Total debt" }]}
                formatX={monthLabel}
                formatY={(v) => `$${v.toFixed(2)} trillion`}
                formatTick={(v) => `$${v.toFixed(0)}`}
                label={`US government debt from ${monthLabel(facts.trend[0].period)} to ${monthLabel(facts.debt.period)}, now ${money(facts.debt.value)}`}
              />
            </div>
          </Card>
        )}
      </div>
      <Holders facts={facts} />
      <p className="mt-2 text-xs text-muted-foreground">US Department of the Treasury: Fiscal Data and Treasury International Capital.</p>
    </section>
  );
}
