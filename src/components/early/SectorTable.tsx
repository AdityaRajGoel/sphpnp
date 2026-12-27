import { Link } from "react-router-dom";
import { Card } from "@/components/ui/card";
import SectionHeader from "@/components/ui/section-header";
import {
  METRICS, changeText, figureText, monthsLabel, quarterFigures, resultState,
  type Indicator, type ResultDates, type Sector,
} from "@/lib/early-numbers";
import { shortDate } from "@/lib/market-data";

const NOWHERE: ResultDates = { declared: [], due: [] };

/** One sector's companies side by side: the quarter so far, a year earlier, and whether the results are out. */
export default function SectorTable({ sector, rows, dates = NOWHERE }: { sector: Sector; rows: Indicator[]; dates?: ResultDates }) {
  const [lead, second] = sector.metrics;
  const of = (symbol: string, metric = lead) => {
    const row = rows.find((r) => r.symbol === symbol && r.metric === metric);
    return row ? quarterFigures(row)[0] : undefined;
  };
  const companies = sector.companies.flatMap(([symbol, name]) => { const now = of(symbol); return now ? [{ symbol, name, now }] : []; })
    .sort((a, b) => b.now.value - a.now.value);
  if (companies.length === 0) return null;
  const { months, period } = companies[0].now;
  const head = "px-3 py-2.5 text-right align-bottom font-medium max-sm:!whitespace-normal sm:whitespace-nowrap sm:px-4";
  // Left out on a phone so the change fits on the screen; the company's own page has it.
  const wideOnly = "max-sm:hidden";
  const cell = "whitespace-nowrap px-3 py-2.5 text-right tabular-nums sm:px-4";
  // A second column only where both figures cover the same insurer or bank in full.
  const showSecond = second !== undefined && sector.id !== "general";

  return (
    <section aria-labelledby={`${sector.id}-heading`} className="mt-10">
      <SectionHeader compact id={`${sector.id}-heading`} title={sector.title} description={<>{METRICS[lead].label}, {monthsLabel(months)}. {METRICS[lead].explains}</>} className="mb-4" />
      <Card tabIndex={0} role="region" aria-label={`${sector.title}, ${METRICS[lead].label}`} className="overflow-x-auto p-0">
        <table className="w-full text-sm">
          <caption className="sr-only">{sector.title}: {METRICS[lead].label}, {monthsLabel(months)}</caption>
          <thead className="bg-muted/40 text-muted-foreground">
            <tr>
              <th scope="col" className="px-3 py-2.5 text-left font-medium sm:px-4">Company</th>
              <th scope="col" className={head}>{METRICS[lead].label}</th>
              <th scope="col" className={`${head} ${wideOnly}`}>A year earlier</th>
              <th scope="col" className={head}>Change</th>
              {showSecond && <th scope="col" className={head}>{METRICS[second].label}, change</th>}
              <th scope="col" className={head}>Results</th>
            </tr>
          </thead>
          <tbody>
            {companies.map(({ symbol, name, now }) => {
              const state = resultState(symbol, period, dates);
              return (
                <tr key={symbol} className="border-t">
                  <th scope="row" className="min-w-28 px-3 py-2.5 text-left font-medium sm:px-4">
                    <Link to={`/stock/${encodeURIComponent(symbol)}#before-results`} className="underline-offset-2 hover:text-secondary hover:underline">{name}</Link>
                  </th>
                  <td className={cell}>{figureText(lead, now.value)}</td>
                  <td className={`${cell} ${wideOnly}`}>{now.yearAgo === null ? "—" : figureText(lead, now.yearAgo)}</td>
                  <td className={cell}>{changeText(now.growth)}</td>
                  {showSecond && <td className={cell}>{changeText(of(symbol, second)?.growth ?? null)}</td>}
                  <td className={cell}>{state.kind === "waiting" ? "No date yet" : `${state.kind === "due" ? "Due" : "Out"} ${shortDate(state.on)}`}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </Card>
      <p className="mt-3 max-w-prose text-sm text-muted-foreground">{sector.means}</p>
      <p className="mt-1 text-xs text-muted-foreground">
        Source: <a href={sector.source.url} target="_blank" rel="noopener noreferrer nofollow" className="underline underline-offset-2 hover:text-primary">{sector.source.name}</a>. {sector.timing}
      </p>
    </section>
  );
}
