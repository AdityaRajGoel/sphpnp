import FactsTable, { type FactRow } from "@/components/world/FactsTable";
import Figures, { type Figure } from "@/components/world/Figures";
import type { NowAndBefore, ReportFacts } from "@/lib/sec-company";
import { CURRENCY_WORDS, plain, scaleFor, signed, type Scale } from "@/lib/world-instruments";

const monthOf = (iso: string): string => new Date(`${iso}T00:00:00Z`).toLocaleDateString("en-IN", { month: "short", year: "numeric", timeZone: "UTC" });
const amountIn = (value: number, scale: Scale): string => plain(value / scale.divide, "", scale.digits);
/** "Due within a year", then the calendar year of each of the next four, then the rest. */
const dueLabel = (index: number, end: string): string => (index === 0 ? "Within a year" : index < 5 ? `Year to ${monthOf(`${Number(end.slice(0, 4)) + index + 1}${end.slice(4, 7)}-01`)}` : "Later");

/** Some give one share for several buyers: "Four customers". */
const SEVERAL = /\bcustomers\b/i;
/** Beyond this a percentage only says that the year before was close to nothing. */
const LARGEST_CHANGE = 300;
function changeNote({ value, before }: NowAndBefore): string | undefined {
  const change = before ? (value / before - 1) * 100 : null;
  return change === null || change > LARGEST_CHANGE ? undefined : `${signed(change)} in a year`;
}

function headline({ currency, contracted, research, buybacks, customers, debt, tax }: ReportFacts): Figure[] {
  const money = (value: number): string => { const scale = scaleFor([value]); return `${amountIn(value, scale)} ${scale.name} ${CURRENCY_WORDS[currency] ?? currency}`; };
  const largest = customers.find((c) => !SEVERAL.test(c.name));
  return [
    ...(contracted ? [{ label: "Work contracted, not yet done", value: money(contracted.value), note: changeNote(contracted) }] : []),
    ...(largest ? [{ label: "Largest customer", value: `${plain(largest.share, "%", 0)} of sales`, note: largest.name }] : []),
    ...(research ? [{ label: "Spent on research", value: money(research.value), note: changeNote(research) }] : []),
    ...(buybacks ? [{ label: "Spent on its own shares", value: money(buybacks.value), note: changeNote(buybacks) }] : []),
    ...(debt ? [{ label: "Debt due within a year", value: debt[0] ? money(debt[0]) : "None" }] : []),
    ...(tax ? [{ label: "Tax as a share of profit", value: plain(tax.value, "%"), note: tax.before === null ? undefined : `${plain(tax.before, "%")} the year before` }] : []),
  ];
}

/** Large customers, work in hand and debt that falls due, as the company's yearly report gives them. */
export default function ReportHighlights({ name, facts }: { name: string; facts: ReportFacts }) {
  const { customers, debt, end, currency } = facts;
  const scale = scaleFor(debt ?? []), most = Math.max(1, ...(debt ?? []).map((d) => d ?? 0));
  const buyers: FactRow[] = customers.map((c) => ({ key: c.name, name: <span translate="no">{c.name}</span>, share: c.share, cells: [plain(c.share, "%", 0), plain(c.before, "%", 0)] }));
  const due: FactRow[] = (debt ?? []).flatMap((value, i) => (value === null ? [] : [{ key: String(i), name: dueLabel(i, end), share: (value / most) * 100, cells: [amountIn(value, scale)] }]));
  const both = buyers.length > 0 && due.length > 0, yearsAfterMissing = due.length > 0 && debt?.at(-1) === null;
  return (
    <>
      <Figures label={`From the yearly report of ${name}`} figures={headline(facts)} />
      {(buyers.length > 0 || due.length > 0) && (
        <div className={`mt-5 grid gap-5 [&>*]:min-w-0 ${both ? "lg:grid-cols-2" : "max-w-3xl"}`}>
          {buyers.length > 0 && <FactsTable caption="Customers that bring a tenth of sales or more" captionShown head="Customer" columns={["Share of sales", "Year before"]} rows={buyers} />}
          {due.length > 0 && <FactsTable caption="When its long-term debt falls due" captionShown head="Due" columns={[`${scale.name[0].toUpperCase()}${scale.name.slice(1)} ${CURRENCY_WORDS[currency] ?? currency}`]} rows={due} />}
        </div>
      )}
      <p className="mt-3 text-xs text-muted-foreground">
        <span>{`From the report for the year to ${monthOf(end)}.`}</span>{buyers.length > 0 && <>{" "}<span>Many companies give a customer's share without its name.</span></>}
        {yearsAfterMissing && <>{" "}<span>It gives no figure for debt due after the years shown.</span></>}
      </p>
    </>
  );
}
