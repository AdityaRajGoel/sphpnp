import { useId, type ReactNode } from "react";
import { Link } from "react-router-dom";
import { Card } from "@/components/ui/card";
import SectionHeader from "@/components/ui/section-header";
import { useStackTable } from "@/hooks/use-stack-table";
import { linkHref, shortCompanyName } from "@/lib/company-links";
import { noticeText, type Notice } from "@/lib/daily-edition";
import { signedPercent } from "@/lib/format-market";
import { shortRupees, webHref } from "@/lib/stock-disclosures";

export const linkStyle = "underline-offset-4 hover:text-secondary hover:underline";

/** One block of the day: a heading, what is in it, and where it came from. */
export function Block({ title, source, more, children }: { title: string; source: string; more?: { to: string; label: string }; children: ReactNode }) {
  const id = useId();
  return (
    <section aria-labelledby={id} className="mt-10 min-w-0">
      <SectionHeader compact id={id} title={title} action={more && <Link to={more.to} className={`text-sm font-medium ${linkStyle}`}>{more.label}</Link>} />
      <div className="mt-3">{children}</div>
      <p className="mt-2 text-xs text-muted-foreground">{source}</p>
    </section>
  );
}

export const Note = ({ children }: { children: ReactNode }) => <Card className="p-4 text-sm text-muted-foreground">{children}</Card>;

export type Row = { key: string; name: ReactNode; cells: ReactNode[] };

/** Up to this many columns a table fits a 360px phone as it is; wider ones read as cards there. */
const FITS_PHONE = 3;

/** A real table with a caption. */
export function DayTable({ caption, head, rows }: { caption: string; head: string[]; rows: Row[] }) {
  const ref = useStackTable();
  return (
    <Card className="overflow-x-auto p-0">
      <table ref={ref} className={`w-full text-sm ${head.length > FITS_PHONE ? "stack-table" : ""}`}>
        <caption className="px-4 py-2.5 text-left text-sm font-semibold">{caption}</caption>
        <thead className="bg-muted/40 text-xs text-muted-foreground">
          <tr>{head.map((h, i) => <th key={h} scope="col" className={`px-3 py-2 font-medium ${i === 0 ? "pl-4 text-left" : "text-right"}`}>{h}</th>)}</tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.key} className="border-t">
              <th scope="row" className="break-words py-2.5 pl-4 pr-3 text-left font-medium">{r.name}</th>
              {r.cells.map((c, i) => <td key={i} className="px-3 py-2.5 text-right tabular-nums">{c}</td>)}
            </tr>
          ))}
        </tbody>
      </table>
    </Card>
  );
}

export const Company = ({ symbol, name }: { symbol: string; name?: string | null }) => (
  <Link to={linkHref("stock", symbol)} translate="no" className={linkStyle}>{shortCompanyName(name ?? symbol)}</Link>
);

/** Text that may run long, wrapped so a filing's wording never widens the table. */
export const Long = ({ children }: { children: ReactNode }) => <span translate="no" className="inline-block max-w-[18rem] whitespace-normal break-words">{children}</span>;

/** What the company filed around the day, set beside its move and never given as the reason for it. */
const Notices = ({ list }: { list: Notice[] }) => (
  <ul className="mt-0.5 text-xs font-normal text-muted-foreground">
    {list.map((n) => (
      <li key={n.kind}>
        {webHref(n.url) ? <a href={webHref(n.url)} target="_blank" rel="noopener noreferrer" className="underline underline-offset-2 hover:text-secondary">{noticeText(n)}</a> : noticeText(n)}
      </li>
    ))}
  </ul>
);

/** A company with one quieter line under its name, and what it filed. */
export const CompanyLine = ({ symbol, name, note, notices }: { symbol: string; name?: string | null; note: ReactNode; notices?: Notice[] }) => (
  <>
    <Company symbol={symbol} name={name} />
    <span className="block text-xs font-normal tabular-nums text-muted-foreground">{note}</span>
    {notices && <Notices list={notices} />}
  </>
);

/** A day's change, always with its sign; a dash when it cannot be trusted. */
export const Change = ({ pct }: { pct: number | null }) =>
  pct === null
    ? <span className="text-muted-foreground"><span aria-hidden="true">—</span><span className="sr-only">not shown</span></span>
    : <span className={pct > 0 ? "text-gain" : pct < 0 ? "text-destructive" : undefined}>{signedPercent(pct)}</span>;
