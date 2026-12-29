import { SectionHeading } from "@/components/markets/chart-kit";
import { nameOf } from "@/lib/moves-together-data";
import { durationWords, simulate, sharedSpan, type Choices, type Input } from "@/lib/past-value";
import { monthLabel, rupees } from "./format";
import PastChart from "./PastChart";
import ResultCards from "./ResultCards";
import YearTable from "./YearTable";

const Note = ({ children }: { children: string }) => <p className="rounded-lg border bg-muted/40 px-4 py-3 text-sm text-foreground">{children}</p>;

/** Everything worked out from the loaded series, with what had to be left out or shortened said first. */
export default function Outcome({ inputs, choices }: { inputs: Input[]; choices: Choices }) {
  const usable = inputs.filter((i) => i.series.size > 1);
  const missing = inputs.filter((i) => i.series.size <= 1);
  const span = sharedSpan(usable, choices.years);
  const left = missing.map((m) => <Note key={m.symbol}>{`No monthly prices are stored for ${nameOf(m.symbol)}, so it is left out.`}</Note>);
  if (!span) return <div className="space-y-4">{left}<Note>These choices do not share enough months of prices to compare. Please pick another.</Note></div>;
  const run = simulate(usable, span, choices.amount, choices.mode);
  const period = `${monthLabel(span.from)} to ${monthLabel(span.to)}`;
  const paid = choices.mode === "once"
    ? `${rupees(choices.amount)} put in once at the end of ${monthLabel(span.from)}.`
    : `${rupees(choices.amount)} put in at the end of each month, ${span.months} times, from ${monthLabel(span.from)}.`;
  return (
    <div className="space-y-6">
      {left}
      {span.short && <Note>{`Shared prices start in ${monthLabel(span.from)}, so this shows ${durationWords(span.months)}, not ${durationWords(choices.years * 12)}. The same shorter period is used for every choice.`}</Note>}
      {span.short && span.limitedBy.length < usable.length && <p className="text-xs text-muted-foreground">{`The shortest price history here: ${span.limitedBy.map(nameOf).join(", ")}.`}</p>}
      <section aria-labelledby="pv-became" aria-live="polite" className="space-y-4">
        <SectionHeading id="pv-became" title="What the money became" subtitle={period} />
        <p className="text-sm text-muted-foreground">{paid}</p>
        <ResultCards results={run.results} />
      </section>
      <section aria-labelledby="pv-path" className="space-y-4">
        <SectionHeading id="pv-path" title="The path it took" subtitle="Value at each month end, with the money put in." />
        <PastChart run={run} />
      </section>
      <section aria-labelledby="pv-years" className="space-y-4">
        <SectionHeading id="pv-years" title="Year by year" subtitle="Value at the end of each year, in rupees." />
        <YearTable run={run} />
      </section>
    </div>
  );
}
