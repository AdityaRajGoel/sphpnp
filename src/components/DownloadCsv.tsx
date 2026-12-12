import { Download } from "lucide-react";
import { Button } from "@/components/ui/button";
import { downloadCsv, todayStamp } from "@/lib/exportData";

export type CsvColumn<T> = { header: string; value: (row: T) => string | number | null | undefined };

/** Pure: rows + columns to the header and cell matrix toCsv takes. Numbers stay raw (no Indian grouping, no symbols). */
export function csvTable<T>(rows: T[], columns: CsvColumn<T>[]) {
  return { headers: columns.map((c) => c.header), cells: rows.map((r) => columns.map((c) => c.value(r))) };
}

/** "Download CSV" button for rows already on screen. Filename gets today's date appended. */
export default function DownloadCsv<T>({ rows, columns, filename, className }: { rows: T[]; columns: CsvColumn<T>[]; filename: string; className?: string }) {
  return (
    <Button
      type="button" variant="outline" size="sm" className={className ?? "h-11 md:h-9"} disabled={rows.length === 0}
      onClick={() => { const t = csvTable(rows, columns); downloadCsv(`${filename}-${todayStamp()}`, t.headers, t.cells); }}
    >
      <Download className="h-4 w-4" aria-hidden="true" /><span className="ml-1.5">Download CSV</span>
    </Button>
  );
}
