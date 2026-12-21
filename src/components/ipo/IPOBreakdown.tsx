import { CalendarClock, ClipboardList, PieChart } from "lucide-react";
import { Card, CardContent } from "@/components/ui/card";
import { ShareChart } from "@/components/ipo/IPOSectionInfographic";
import { formatDate, type Ipo } from "@/lib/ipo";
import { ipoInsights, issueSteps, type IssueStep } from "@/lib/ipo-insights";
import { AutoTerm } from "@/components/ui/term";

const STEP_TAG: Record<IssueStep["state"], string | null> = { done: "Done", today: "Today", next: "Next", later: null };

const Heading = ({ icon: Icon, title, subtitle }: { icon: typeof PieChart; title: string; subtitle?: string }) => (
  <div className="flex items-start gap-2">
    <Icon className="mt-1 h-5 w-5 shrink-0 text-secondary" aria-hidden="true" />
    <div>
      <h2 className="text-h3">{title}</h2>
      {subtitle && <p className="text-xs text-muted-foreground">{subtitle}</p>}
    </div>
  </div>
);

/** The issue's timetable as steps, and how the money splits between the company and the selling shareholders. */
export function IPOBreakdownCard({ ipo, today }: { ipo: Ipo; today: string }) {
  const steps = issueSteps(ipo, today);
  const fresh = ipo.fresh_issue_crore ?? 0;
  const ofs = ipo.ofs_crore ?? 0;
  const split = fresh > 0 && ofs > 0
    ? [{ label: "Fresh issue (to the company)", value: fresh, display: `₹${fresh.toLocaleString("en-IN")} Cr` }, { label: "Offer for sale (to sellers)", value: ofs, display: `₹${ofs.toLocaleString("en-IN")} Cr` }]
    : null;
  if (steps.length === 0 && !split) return null;
  return (
    <Card className="min-w-0"><CardContent className="space-y-6 p-4 md:p-6">
      {steps.length > 0 && (
        <div>
          <Heading icon={CalendarClock} title="Issue timetable" subtitle="From the issue's own record. Holidays can move a step to the next working day." />
          <ol className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
            {steps.map((step) => (
              <li key={step.label} aria-current={step.state === "today" || step.state === "next" ? "step" : undefined}
                className={`rounded-lg border p-3 ${step.state === "today" || step.state === "next" ? "border-secondary bg-secondary/10" : "border-border"}`}>
                <p className="text-xs text-muted-foreground">{step.label}</p>
                <p className={`mt-1 text-sm font-semibold tabular-nums ${step.state === "done" ? "text-muted-foreground" : ""}`}>{formatDate(step.date)}</p>
                {STEP_TAG[step.state] && <p className="mt-1 text-xs font-medium">{STEP_TAG[step.state]}</p>}
              </li>
            ))}
          </ol>
        </div>
      )}
      {split && (
        <div>
          <Heading icon={PieChart} title="Where the money goes" subtitle={`Issue size ${ipo.size}: the fresh issue is new money for the company; the offer for sale pays existing shareholders.`} />
          <div className="mt-4"><ShareChart groups={[{ label: null, bars: split }]} /></div>
        </div>
      )}
    </CardContent></Card>
  );
}

/** Financial snapshot and neutral points to check, from the issue page's tables. */
export function IPOResearchCard({ ipo }: { ipo: Ipo }) {
  const { figures, points } = ipoInsights(ipo);
  if (figures.length === 0 && points.length === 0) return null;
  return (
    <section className="mt-8" aria-labelledby="ipo-research-heading">
      <Card><CardContent className="p-4 md:p-6">
        <div id="ipo-research-heading"><Heading icon={ClipboardList} title="Financials and points to check" subtitle="Figures as published for this issue; growth, dilution and the OFS share are worked out from them. Verify against the RHP." /></div>
        {figures.length > 0 && (
          <dl className="mt-5 grid grid-cols-2 gap-3 md:grid-cols-3 lg:grid-cols-4">
            {figures.map((f) => (
              <div key={f.label} className="min-w-0 rounded-lg border border-border p-3">
                <dt className="text-xs text-muted-foreground"><AutoTerm context="ipo">{f.label}</AutoTerm></dt>
                <dd className="mt-1 font-heading text-lg font-bold tabular-nums break-words">{f.value}</dd>
                {f.note && <dd className="mt-0.5 text-xs text-muted-foreground">{f.note}</dd>}
              </div>
            ))}
          </dl>
        )}
        {points.length > 0 && (
          <div className="mt-6">
            <h3 className="font-heading text-base font-bold">Points to check before you decide</h3>
            <ul className="mt-3 list-disc space-y-2 pl-5 text-sm leading-relaxed">
              {points.map((p) => <li key={p}>{p}</li>)}
            </ul>
          </div>
        )}
        <p className="mt-5 text-xs text-muted-foreground">
          Information, not advice: no rating or recommendation to apply. Rajat Finance is an Authorised Person of a SEBI-registered stockbroker, not a SEBI-registered Research Analyst or Investment Adviser.
        </p>
      </CardContent></Card>
    </section>
  );
}
