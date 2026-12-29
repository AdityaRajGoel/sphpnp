import { MONTH_NAMES, monthKey, sizeStep, type MonthTable, type YearRow } from "@/lib/month-by-month";
import { signed } from "@/lib/world-instruments";

/** One blue, deeper for a bigger move either way. The sign is in the figure, not the colour. */
const SHADES = ["bg-blue-50 dark:bg-blue-950/30", "bg-blue-100 dark:bg-blue-950/80", "bg-blue-200 dark:bg-blue-900"];

/** Green or red for the change as it is shown, so that a rounded 0.0% has neither. */
export const tone = (value: number | null): string => {
  const shown = value === null ? 0 : Number(value.toFixed(1));
  return shown > 0 ? "text-gain" : shown < 0 ? "text-destructive" : "";
};

const HEAD = "px-1 py-2 text-right font-medium";
const SIDE = "sticky left-0 z-10 whitespace-nowrap bg-card px-2 py-1.5 text-left font-medium";

function Cell({ value, running }: { value: number | null; running: boolean }) {
  return (
    <td className="p-0.5 text-right align-top">
      <span className={`block rounded px-1 py-1.5 tabular-nums ${value === null ? "text-muted-foreground" : SHADES[sizeStep(value)]}`}>
        {signed(value)}
        {running && <span className="block text-[0.7rem] leading-tight">so far</span>}
      </span>
    </td>
  );
}

function Row({ row, unfinished }: { row: YearRow; unfinished: string | null }) {
  const running = !!unfinished?.startsWith(`${row.year}-`);
  return (
    <tr className="border-t">
      <th scope="row" className={`${SIDE} align-top tabular-nums`}><span className="block py-1">{row.year}</span></th>
      {row.cells.map((value, m) => <Cell key={m} value={value} running={unfinished === monthKey(row.year, m)} />)}
      <td className={`px-2 py-2 text-right align-top font-semibold tabular-nums ${tone(row.total)}`}>
        {signed(row.total)}
        {running && <span className="block text-[0.7rem] font-normal leading-tight text-muted-foreground">so far</span>}
      </td>
    </tr>
  );
}

/** Years down, January to December across. Scrolls inside its own card on a narrow screen. */
export default function MonthGrid({ table, caption }: { table: MonthTable; caption: string }) {
  return (
    <div className="overflow-x-auto rounded-xl border bg-card" tabIndex={0} role="group" aria-label={caption}>
      <table className="w-full min-w-[52rem] text-sm">
        <caption className="sr-only">{caption}</caption>
        <thead className="text-muted-foreground">
          <tr>
            <th scope="col" className={SIDE}>Year</th>
            {MONTH_NAMES.map((m) => <th key={m} scope="col" className={HEAD}><span aria-hidden>{m.slice(0, 3)}</span><span className="sr-only">{m}</span></th>)}
            <th scope="col" className="px-2 py-2 text-right font-medium">Whole year</th>
          </tr>
        </thead>
        <tbody>{table.years.map((row) => <Row key={row.year} row={row} unfinished={table.unfinished} />)}</tbody>
        {table.calendar && (
          <tfoot className="border-t-2">
            <tr>
              <th scope="row" className={SIDE}>Years it rose</th>
              {table.calendar.map((c, m) => <td key={m} className="whitespace-nowrap px-1 py-2 text-right tabular-nums">{`${c.rose} of ${c.of}`}</td>)}
              <td />
            </tr>
            <tr className="border-t">
              <th scope="row" className={SIDE}>Middle change</th>
              {table.calendar.map((c, m) => <td key={m} className={`px-1 py-2 text-right tabular-nums ${tone(c.median)}`}>{signed(c.median)}</td>)}
              <td />
            </tr>
          </tfoot>
        )}
      </table>
    </div>
  );
}
