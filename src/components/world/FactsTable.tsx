import { useState, type ReactNode } from "react";
import { Card } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { useStackTable } from "@/hooks/use-stack-table";

export type FactRow = {
  key: string;
  name: ReactNode;
  cells: ReactNode[];
  /** The numbers behind the cells: with them the headings sort. */
  values?: (number | null)[];
  /** Drawn as a bar under the name, 0 to 100. */
  share?: number | null;
  /** India's row, kept in view and shaded. */
  marked?: boolean;
};

/** More number columns than this do not fit across a phone, so there the rows become cards. */
const COLUMNS_ACROSS = 3;

type Props = { caption: string; captionShown?: boolean; head: string; columns: string[]; rows: FactRow[]; /** Rows shown before the button; marked ones always are. */ limit?: number; /** Cards on a phone even with few columns: for cells too wide to stand side by side. */ stack?: boolean };

/** A name and its figures, row by row: the table of the deeper global pages. */
export default function FactsTable({ caption, captionShown = false, head, columns, rows, limit = Infinity, stack = false }: Props) {
  const stackRef = useStackTable();
  const [all, setAll] = useState(false);
  const [sort, setSort] = useState<number | null>(null);
  const stacked = stack || columns.length > COLUMNS_ACROSS;
  const sortable = rows.every((r) => r.values);
  const ordered = sort === null ? rows : [...rows].sort((a, b) => (b.values?.[sort] ?? -Infinity) - (a.values?.[sort] ?? -Infinity));
  const shown = all ? ordered : ordered.filter((r, i) => i < limit || r.marked);
  const pad = stacked ? "px-3" : "px-2 max-sm:px-1.5";
  return (
    <>
      <Card tabIndex={0} role="region" aria-label={caption} className="self-start overflow-x-auto p-0">
        <table ref={stacked ? stackRef : undefined} className={`w-full text-sm ${stacked ? "stack-table" : ""}`}>
          <caption className={captionShown ? "px-4 pb-2 pt-4 text-left font-semibold" : "sr-only"}>{caption}</caption>
          <thead className="bg-muted/40 text-muted-foreground">
            <tr>
              <th scope="col" className="px-4 py-2.5 text-left align-bottom font-medium">{head}</th>
              {columns.map((label, i) => (
                <th key={label} scope="col" aria-sort={sortable && sort === i ? "descending" : undefined} className={`${pad} py-2.5 text-right align-bottom font-medium last:pr-4 max-sm:whitespace-normal max-sm:last:pr-3`}>
                  {sortable
                    ? <button type="button" aria-pressed={sort === i} onClick={() => setSort(sort === i ? null : i)} className={`-my-2 inline-flex min-h-8 min-w-8 items-center justify-end text-right hover:text-foreground ${sort === i ? "font-semibold text-foreground underline underline-offset-4" : ""}`}>{label}</button>
                    : label}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {shown.map((r) => (
              <tr key={r.key} className={`border-t ${r.marked ? "bg-muted/40 font-medium" : ""}`}>
                <th scope="row" className={`min-w-24 px-4 py-2 text-left align-top ${r.marked ? "font-medium" : "font-normal"}`}>
                  {r.name}
                  {typeof r.share === "number" && <span aria-hidden className="mt-1.5 block h-1.5 overflow-hidden rounded-full bg-muted"><span className="block h-full rounded-full bg-secondary" style={{ width: `${Math.max(0, Math.min(100, r.share))}%` }} /></span>}
                </th>
                {r.cells.map((cell, i) => <td key={columns[i]} className={`${pad} py-2 text-right align-top tabular-nums last:pr-4 max-sm:last:pr-3`}>{cell}</td>)}
              </tr>
            ))}
          </tbody>
        </table>
      </Card>
      {shown.length < rows.length && <button type="button" onClick={() => setAll(true)} className="mt-3 inline-flex min-h-11 items-center rounded-md border px-3 text-sm font-medium hover:border-secondary/50 md:min-h-9">{`Show all ${rows.length}`}</button>}
    </>
  );
}

/** Stands where a report will be: while it loads, or when it could not be read. */
export function ReportNotice({ loading }: { loading: boolean }) {
  if (loading) return <div aria-busy="true" className="space-y-4"><Skeleton className="h-24 w-full" /><Skeleton className="h-96 w-full" /></div>;
  return <Card className="p-8 text-center text-sm text-muted-foreground">These figures could not be loaded. Please try again in a few minutes.</Card>;
}
