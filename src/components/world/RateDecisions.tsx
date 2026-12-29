import { Link } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { SectionHeading } from "@/components/markets/chart-kit";
import FactsTable, { type FactRow } from "@/components/world/FactsTable";
import type { Meeting } from "@/data/central-bank-meetings";
import { nextDecisions, type NextDecision } from "@/lib/central-banks";
import { istToday } from "@/lib/market-data";
import { marketHref } from "@/lib/market-pages";
import { getPolicyRates, policyPercent, policyRates, type PolicyRate } from "@/lib/policy-rates";

const dayLabel = (iso: string) => new Date(`${iso}T00:00:00Z`).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });
const link = "underline-offset-4 hover:text-secondary hover:underline";
const DAY = 24 * 60 * 60_000;
const BANK_ECONOMY: Record<string, string> = { Fed: "USA", ECB: "EMU", BoE: "GBR", BoJ: "JPN", RBA: "AUS", BoC: "CAN", SNB: "CHE" };

function rateCell(rate: PolicyRate | undefined) {
  if (!rate) return "—";
  return <><span className="whitespace-nowrap">{policyPercent(rate.rate)}</span><span className="block text-xs text-muted-foreground">{dayLabel(rate.date)}</span></>;
}

function dayCell(meeting: Meeting | null) {
  if (!meeting) return <span className="text-muted-foreground">Not added yet</span>;
  return <><span className="whitespace-nowrap">{dayLabel(meeting.date)}</span>{meeting.tentative && <span className="block text-xs text-muted-foreground">Tentative</span>}</>;
}

const toRow = ({ bank, next, after }: NextDecision, rates: PolicyRate[]): FactRow => ({
  key: bank.short,
  name: <Link to={`${marketHref(bank.slug)}/economy`} className={`font-semibold ${link}`}>{bank.bank}</Link>,
  cells: [
    ...(rates.length > 0 ? [rateCell(rates.find((r) => r.code === BANK_ECONOMY[bank.short]))] : []),
    dayCell(next),
    dayCell(after),
    <a href={bank.source} target="_blank" rel="noreferrer" aria-label={`${bank.bank} schedule`} className="inline-flex min-h-11 items-center underline underline-offset-4 hover:text-secondary sm:min-h-6">Schedule</a>,
  ],
});

/** When the big central banks next say what they will do with interest rates. */
export default function RateDecisions() {
  const rows = nextDecisions(istToday());
  const { data } = useQuery({ queryKey: ["policy-rates"], queryFn: () => getPolicyRates(), staleTime: DAY });
  const rates = policyRates(data ?? []);
  const over = rows.every((r) => !r.next);
  const read = dayLabel(rows[0].bank.read);
  return (
    <section aria-labelledby="rate-decisions" className="mt-12 scroll-mt-28">
      <SectionHeading id="rate-decisions" title="Next interest rate decisions" subtitle="The day each central bank announces whether its interest rate changes." />
      {over && <p className="mt-3 text-sm">The dates we hold for 2027 are over. Next year's are not added yet.</p>}
      <div className="mt-4"><FactsTable caption="Next interest rate decisions" head="Central bank" columns={[...(rates.length > 0 ? ["Latest rate"] : []), "Next decision", "The one after", "Bank's own page"]} rows={rows.map((r) => toRow(r, rates))} stack /></div>
      <p className="mt-2 text-xs text-muted-foreground">{`Read from each bank's own schedule page on ${read}. A tentative date can still change.`}</p>
      {rates.length > 0 && <p className="mt-1 text-xs text-muted-foreground">Rates are from the Bank for International Settlements (BIS). The US figure is the middle of the Federal Reserve's target range.</p>}
      <p className="mt-1 text-xs text-muted-foreground">Each date is the day in that country. The US Federal Reserve announces in the afternoon in Washington, so the news reaches India late at night, sometimes after midnight.</p>
      <p className="text-xs text-muted-foreground"><Link to="/economy/calendar" className="inline-flex min-h-11 items-center underline underline-offset-4 hover:text-secondary">Reserve Bank of India dates are on the economy calendar</Link></p>
    </section>
  );
}
