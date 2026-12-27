import { ExternalLink } from "lucide-react";
import { Bar, BarChart, CartesianGrid, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { Card } from "@/components/ui/card";
import { CHART, axisTick, tooltipStyle, yAxisWidth } from "@/components/markets/chart-kit";
import { shortDate } from "@/lib/market-data";
import { filingTitle, yearlyLinks, type RecordYear, type SecFiling } from "@/lib/sec-company";
import { bigDollars, plain, scaleFor, signed, type Scale } from "@/lib/world-instruments";

const monthOf = (iso: string): string => new Date(`${iso}T00:00:00Z`).toLocaleDateString("en-IN", { month: "short", year: "numeric", timeZone: "UTC" });
const DAYS_IN_YEAR = 365.25;
const DAY_MS = 86_400_000;

type Column = { label: string; value: (y: RecordYear) => number | null; as: "amount" | "share" };
const COLUMNS: Column[] = [
  { label: "Revenue", value: (y) => y.revenue, as: "amount" },
  { label: "Net profit", value: (y) => y.net, as: "amount" },
  { label: "Net profit margin", value: (y) => (y.net !== null && y.revenue !== null && y.revenue > 0 ? (y.net / y.revenue) * 100 : null), as: "share" },
  { label: "Cash from operations", value: (y) => y.operating_cash, as: "amount" },
  { label: "Research and development", value: (y) => y.research, as: "amount" },
  { label: "Dividends paid", value: (y) => y.dividends, as: "amount" },
  { label: "Shares bought back", value: (y) => y.buybacks, as: "amount" },
];

/** "Revenue went from $37.5 billion in the year to Sep 2008 to … , 14.8% a year." */
function growthSentence(years: RecordYear[]): string | null {
  const [first, last] = [years[0], years[years.length - 1]];
  if (!first.revenue || !last.revenue || first.revenue <= 0 || last.revenue <= 0) return null;
  const span = (Date.parse(last.end) - Date.parse(first.end)) / DAY_MS / DAYS_IN_YEAR;
  const rate = ((last.revenue / first.revenue) ** (1 / span) - 1) * 100;
  return `Revenue went from ${bigDollars(first.revenue)} in the year to ${monthOf(first.end)} to ${bigDollars(last.revenue)} in the year to ${monthOf(last.end)}, ${signed(rate).replace("+", "")} a year.`;
}

function RecordChart({ name, years, scale }: { name: string; years: RecordYear[]; scale: Scale }) {
  const data = years.map((y) => ({ end: y.end, revenue: y.revenue === null ? null : y.revenue / scale.divide, net: y.net === null ? null : y.net / scale.divide }));
  const amount = (v: number) => plain(v, "", 0);
  return (
    <Card className="p-4 sm:p-5">
      <h3 className="text-sm font-semibold">Revenue and net profit, {scale.name} US dollars</h3>
      <div className="mt-3 h-64" role="img" aria-label={`Revenue and net profit of ${name} by year; the figures are in the table below`}>
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={data} barGap={1} margin={{ top: 4, right: 4, bottom: 0, left: 0 }}>
            <CartesianGrid vertical={false} stroke={CHART.grid} strokeDasharray="3 3" />
            <XAxis dataKey="end" tick={axisTick} tickFormatter={(iso: string) => iso.slice(0, 4)} tickLine={false} axisLine={false} minTickGap={12} />
            <YAxis tick={axisTick} tickFormatter={amount} width={yAxisWidth(data.flatMap((d) => [d.revenue, d.net]), amount)} tickLine={false} axisLine={false} />
            <ReferenceLine y={0} stroke={CHART.axis} />
            <Tooltip {...tooltipStyle} labelFormatter={(iso: string) => `Year to ${shortDate(iso)}`} formatter={(v: number, key: string) => [plain(v, "", scale.digits), key]} />
            <Bar dataKey="revenue" name="Revenue" fill={CHART.primary} radius={[2, 2, 0, 0]} isAnimationActive={false} />
            <Bar dataKey="net" name="Net profit" fill={CHART.accent} radius={[2, 2, 0, 0]} isAnimationActive={false} />
          </BarChart>
        </ResponsiveContainer>
      </div>
      <p className="mt-2 flex flex-wrap gap-x-4 text-xs text-muted-foreground">
        {[["Revenue", CHART.primary], ["Net profit", CHART.accent]].map(([label, colour]) => <span key={label} className="inline-flex items-center gap-1.5"><span aria-hidden className="h-2.5 w-2.5 rounded-sm" style={{ background: colour }} />{label}</span>)}
      </p>
    </Card>
  );
}

/** Every yearly report since 2008: a chart of sales and profit, and the figures behind it. */
export function LongRecord({ name, years }: { name: string; years: RecordYear[] }) {
  const scale = scaleFor(years.flatMap((y) => [y.revenue, y.net]));
  const newest = [...years].reverse();
  const columns = COLUMNS.filter((c) => years.some((y) => c.value(y) !== null));
  const sentence = growthSentence(years);
  const text = (column: Column, y: RecordYear): string => { const v = column.value(y); return column.as === "share" ? plain(v, "%") : plain(v === null ? null : v / scale.divide, "", scale.digits); };
  return (
    <>
      {sentence && <p className="mb-4 max-w-3xl text-sm">{sentence}</p>}
      <RecordChart name={name} years={years} scale={scale} />
      <p className="mt-4 text-sm text-muted-foreground">Amounts in {scale.name} US dollars.</p>
      <Card tabIndex={0} role="region" aria-label={`Yearly record of ${name}`} className="mt-2 overflow-x-auto p-0">
        <table className="w-full text-sm">
          <caption className="sr-only">{name}, yearly figures filed with the US regulator, newest first</caption>
          <thead className="bg-muted/40 text-muted-foreground">
            <tr>
              <th scope="col" className="sticky left-0 bg-muted px-3 py-2.5 text-left font-medium sm:px-4">Year to</th>
              {columns.map((c) => <th key={c.label} scope="col" className="min-w-24 px-3 py-2.5 text-right align-bottom font-medium sm:px-4">{c.label}</th>)}
            </tr>
          </thead>
          <tbody>
            {newest.map((y) => (
              <tr key={y.end} className="border-t">
                <th scope="row" className="sticky left-0 whitespace-nowrap bg-card px-3 py-2 text-left font-normal sm:px-4">{monthOf(y.end)}</th>
                {columns.map((c) => <td key={c.label} className="whitespace-nowrap px-3 py-2 text-right tabular-nums sm:px-4">{text(c, y)}</td>)}
              </tr>
            ))}
          </tbody>
        </table>
      </Card>
      <p className="mt-2 text-xs text-muted-foreground">As the company filed them with the US Securities and Exchange Commission. A dash means the filing gives no such figure.</p>
    </>
  );
}

const SHOWN = 12;
const link = "inline-flex items-center gap-1 underline underline-offset-4 hover:text-secondary";

/** What the company told the regulator, newest first, and each yearly report by its year. */
export function SecFilings({ name, filings }: { name: string; filings: SecFiling[] }) {
  const yearly = yearlyLinks(filings);
  return (
    <>
      <Card className="p-0">
        <ul className="divide-y" aria-label={`Latest filings of ${name}`}>
          {filings.slice(0, SHOWN).map((f) => (
            <li key={f.url} className="flex flex-wrap items-baseline justify-between gap-x-4 px-4 py-2.5 text-sm">
              <a href={f.url} target="_blank" rel="noopener noreferrer" className={`${link} max-md:min-h-9`}>{filingTitle(f)}<ExternalLink className="h-3.5 w-3.5 shrink-0" aria-label="(opens in a new tab)" /></a>
              <span className="text-xs text-muted-foreground">{f.form} · {shortDate(f.date)}</span>
            </li>
          ))}
        </ul>
      </Card>
      {yearly.length > 0 && (
        <div className="mt-3 flex flex-wrap items-baseline gap-x-3 gap-y-1 text-sm">
          <span className="text-muted-foreground">Yearly reports filed in</span>
          <ul className="flex flex-wrap gap-x-3" aria-label={`Yearly reports of ${name}`}>
            {yearly.map((f) => <li key={f.url}><a href={f.url} target="_blank" rel="noopener noreferrer" className={`${link} max-md:min-h-9`}>{f.date.slice(0, 4)}</a></li>)}
          </ul>
        </div>
      )}
    </>
  );
}
