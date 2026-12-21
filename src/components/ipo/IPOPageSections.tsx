import { useEffect, useState } from "react";
import { FileText } from "lucide-react";
import { Card, CardContent } from "@/components/ui/card";
import { factRowsFromLines, PEER_WIDGET, peerSummary } from "../../../supabase/functions/_shared/ipo-detail";
import { decodeEntities, isSectionFigure as isFigure, sectionTableHasHeader, tidySectionCell as tidyCell, type IpoPageSection } from "@/lib/ipo";
import { deriveSectionInfographic } from "@/lib/ipo-infographics";
import IPOSectionInfographic from "@/components/ipo/IPOSectionInfographic";
import IPOSectionViewToggle, { SECTION_VIEW_KEY, type SectionView } from "@/components/ipo/IPOSectionViewToggle";
import { AutoTerm } from "@/components/ui/term";
import { cleanSectionLines, dropEmptyRows, hideEmptyCategoryApplications, isKeyValueTable, isPriceJourneyTable, unifyRupeeColumns } from "@/lib/ipo-sections";

/** "IPO Open Fri, Sep 18, 2026" -> ["IPO Open", "Fri, Sep 18, 2026"]: the timetable's one-line steps. */
const DATED_STEP = /^(.+?)\s+((?:Mon|Tue|Wed|Thu|Fri|Sat|Sun),\s+[A-Z][a-z]{2}\s+\d{1,2},\s+\d{4})$/;

/** Sections that read better across the full width: wide tables and long prose. */
const isWide = (section: IpoPageSection) =>
  section.tables.some((rows) => (rows[0]?.length ?? 0) >= 4) || section.lines.join(" ").length > 400;

/** Label/value facts: label above value on phones, side by side from sm up. Values wrap, never clip. */
function KeyValueList({ rows }: { rows: string[][] }) {
  return (
    <dl className="divide-y divide-border rounded-lg bg-card text-sm">
      {rows.map(([label, value], i) => (
        <div key={i} className="flex flex-col gap-0.5 p-2.5 sm:flex-row sm:items-start sm:justify-between sm:gap-4">
          <dt className="min-w-0 text-muted-foreground sm:max-w-[45%] sm:shrink-0"><AutoTerm context="ipo">{label}</AutoTerm></dt>
          <dd className="min-w-0 break-words font-medium tabular-nums sm:text-right">{value}</dd>
        </div>
      ))}
    </dl>
  );
}

function SectionTable({ rows }: { rows: string[][] }) {
  const cells = rows.map((row) => row.map((cell, i) => tidyCell(cell, i > 0 ? row[0] : undefined))).filter((row) => row.some((cell) => cell !== ""));
  const tidy = dropEmptyRows(hideEmptyCategoryApplications(unifyRupeeColumns(cells)));
  if (tidy.length === 0) return null;
  if (isKeyValueTable(tidy)) return <KeyValueList rows={tidy} />;
  const hasHeader = sectionTableHasHeader(tidy);
  const header = hasHeader ? tidy[0] : null;
  const body = hasHeader ? tidy.slice(1) : tidy;
  // A column is numeric when every body cell in it is a figure; text columns
  // wrap and sit left. Right-aligning and no-wrapping every column stretched
  // "Objects of the issue" to 918px and pushed its descriptions off-screen.
  const numeric = (header ?? body[0] ?? []).map((_, i) => i > 0 && body.every((row) => isFigure(row[i] ?? "")));
  // Wide tables scroll on phones; the row label stays pinned so figures keep their meaning.
  // A serial "#" column ("Objects of the issue") is neither pinned nor widened.
  const labelled = body.some((row) => (row[0] ?? "").length > 3);
  const pin = header !== null && header.length >= 3 && labelled ? "sticky left-0 z-[1]" : "";
  return (
    <div className="max-w-full overflow-x-auto rounded-lg bg-card">
      <table className="w-full text-sm">
        {header && (
          <thead className="bg-muted">
            <tr>
              {header.map((cell, i) => (
                <th key={i} scope="col" className={`p-2.5 font-semibold ${numeric[i] ? "text-right whitespace-nowrap" : "text-left"} ${i === 0 ? `${pin} bg-muted` : ""}`}><AutoTerm context="ipo">{cell}</AutoTerm></th>
              ))}
            </tr>
          </thead>
        )}
        <tbody>
          {body.map((row, r) => (
            <tr key={r} className="border-t border-border first:border-t-0">
              {row.map((cell, i) =>
                i === 0 ? (
                  <th key={i} scope="row" className={`p-2.5 text-left font-normal text-muted-foreground align-top ${header && labelled ? `min-w-[8rem] ${pin} bg-card` : ""}`}><AutoTerm context="ipo">{cell}</AutoTerm></th>
                ) : (
                  <td
                    key={i}
                    className={`p-2.5 align-top break-words ${
                      header
                        ? numeric[i] ? "text-right tabular-nums whitespace-nowrap" : "text-left min-w-[10rem]"
                        : `text-right tabular-nums ${cell.length <= 24 ? "whitespace-nowrap" : ""}`
                    }`}
                  >
                    {cell || "—"}
                  </td>
                ),
              )}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

/** Link captions the source page left behind without their links ("View More »", "IPO Anchor Investors List"). */
const ORPHAN_LINK = /^(view more|ipo .{3,40} (details|list))\W*$/i;

/**
 * An "IPO Details" section stored as loose lines, before the parser read the December 2026
 * layout, reads as the label/value table a fresh parse gives. Every other section is as stored.
 */
function displaySection(section: IpoPageSection): IpoPageSection {
  const base: IpoPageSection = {
    ...section,
    lines: cleanSectionLines(section.lines),
    // The peer widget's unnamed per-company price cards: the named peer table holds the same prices.
    tables: PEER_WIDGET.test(section.title) ? section.tables.filter((rows) => !isPriceJourneyTable(rows)) : section.tables,
  };
  if (!/^IPO Details$/i.test(base.title) || base.tables.length > 0) return base;
  const { rows, rest } = factRowsFromLines(base.lines);
  return rows.length > 0 ? { ...base, tables: [rows], lines: rest } : base;
}

/**
 * "Recently listed IPOs in <industry>": the summary sentence, its three figures as a stat
 * row, the peer table, the P/E comparison and the caveat. The source's per-company "price
 * journey" cards are left out (peerSummary): the table holds the same prices.
 */
function PeerSection({ section, showTable }: { section: IpoPageSection; showTable: boolean }) {
  const peer = peerSummary(section);
  return (
    <>
      {peer.summary && <p className="text-sm text-muted-foreground leading-relaxed">{tidyCell(peer.summary)}</p>}
      {peer.stats.length > 0 && (
        <dl className="grid grid-cols-1 gap-3 rounded-lg border bg-card p-3 sm:grid-cols-3">
          {peer.stats.map(([label, value]) => (
            <div key={label} className="min-w-0">
              <dt className="text-xs text-muted-foreground"><AutoTerm context="ipo">{label}</AutoTerm></dt>
              <dd className="font-mono text-lg font-semibold tabular-nums">{value}</dd>
            </div>
          ))}
        </dl>
      )}
      {showTable && peer.tables.map((rows, i) => <SectionTable key={i} rows={rows} />)}
      {peer.pe && <p className="text-sm leading-relaxed"><AutoTerm context="ipo">{tidyCell(peer.pe)}</AutoTerm></p>}
      {peer.note && <p className="text-xs text-muted-foreground leading-relaxed">{peer.note}</p>}
    </>
  );
}

/**
 * Every section of the issue's Chittorgarh page, as the page published it:
 * lot sizes per category, timetable, reservation, anchor investors, company
 * financials, objects of the issue, KPIs, valuation, shareholding, selling
 * shareholders, registrar, lead managers and contact details. Rendered from
 * what was stored, not re-interpreted - the figures are the page's own.
 */
/**
 * The reader's chart/table preference, remembered across issues.
 *
 * Read in an effect rather than in the initial state so the value is identical
 * on the prerendered HTML and the first client render - reading localStorage
 * during render makes them disagree and React discards the server markup.
 * Every access is wrapped: localStorage throws outright in Safari's private
 * mode, and a preference is never worth taking the page down for.
 */
function useSectionView(): [SectionView, (next: SectionView) => void] {
  const [view, setView] = useState<SectionView>("both");

  useEffect(() => {
    try {
      const stored = window.localStorage.getItem(SECTION_VIEW_KEY);
      if (stored === "both" || stored === "chart" || stored === "table") setView(stored);
    } catch {
      // No stored preference available; the default stands.
    }
  }, []);

  const choose = (next: SectionView) => {
    setView(next);
    try {
      window.localStorage.setItem(SECTION_VIEW_KEY, next);
    } catch {
      // The choice still applies to this visit.
    }
  };

  return [view, choose];
}

export default function IPOPageSections({ sections, fetchedAt }: { sections: IpoPageSection[]; fetchedAt: string | null }) {
  const [view, setView] = useSectionView();
  if (sections.length === 0) return null;
  return (
    <section className="mt-8" aria-labelledby="issue-page-heading">
      <div className="flex flex-wrap items-start justify-between gap-3">
      <div className="flex items-center gap-2 min-w-0">
        <FileText className="w-5 h-5 text-secondary shrink-0" />
        <div className="min-w-0">
          <h2 id="issue-page-heading" className="text-h3">Full issue details</h2>
          <p className="text-xs text-muted-foreground">
            Details as published for this issue{fetchedAt ? `, read ${new Intl.DateTimeFormat("en-IN", { dateStyle: "medium", timeStyle: "short" }).format(new Date(fetchedAt))}` : ""}.
            Verify against the RHP before applying.
          </p>
        </div>
      </div>
        <IPOSectionViewToggle value={view} onChange={setView} />
      </div>
      <div className="grid grid-cols-1 lg:grid-cols-2 items-start gap-4 mt-5">
        {/* Brokers' Subscribe/Avoid counts are never shown (research only); fetch-ipos drops them too. */}
        {sections.filter((section) => !/recommendation/i.test(section.title)).map(displaySection).filter((section) => section.tables.length > 0 || section.lines.length > 0).map((section) => {
          // A chart for the handful of sections that have an honest one; the
          // rest (registrar, lead managers, contact details) are unchanged.
          // It sits ABOVE the table rather than replacing any of it - the
          // table is still the record, and the figures being drawn are its own.
          const chart = deriveSectionInfographic(section);
          // A section with no chart always shows its table, whatever the
          // preference - "Charts" must not blank out the timetable, the
          // registrar and the contact details, which have no chart to show.
          const showChart = chart !== null && view !== "table";
          const showTable = chart === null || view !== "chart";
          return (
          <Card key={section.title} className={`min-w-0 ${isWide(section) ? "lg:col-span-2" : ""}`}>
            <CardContent className="p-4 md:p-5 space-y-3">
              <h3 className="font-heading text-base font-bold">{decodeEntities(section.title)}</h3>
              {showChart && chart && <IPOSectionInfographic chart={chart} title={decodeEntities(section.title)} />}
              {PEER_WIDGET.test(section.title) && peerSummary(section).stats.length > 0 ? <PeerSection section={section} showTable={showTable} /> : <>
              {showTable && section.tables.map((rows, i) => <SectionTable key={i} rows={rows} />)}
              {section.lines.length > 0 && section.lines.every((line) => DATED_STEP.test(line)) ? (
                <dl className="text-sm divide-y divide-border rounded-lg bg-card">
                  {section.lines.map((line) => {
                    const [, label, date] = DATED_STEP.exec(line)!;
                    return (
                      <div key={line} className="flex flex-wrap justify-between gap-x-4 gap-y-0.5 p-2.5">
                        <dt className="text-muted-foreground"><AutoTerm context="ipo">{label}</AutoTerm></dt>
                        <dd className="font-medium tabular-nums text-right">{date}</dd>
                      </div>
                    );
                  })}
                </dl>
              ) : section.lines.length > 0 && (
                <div className="space-y-2 text-sm text-muted-foreground leading-relaxed">
                  {section.lines.map((line) => tidyCell(line)).filter((line) => !ORPHAN_LINK.test(line)).map((line, i) => <p key={i} className="break-words">{line}</p>)}
                </div>
              )}
              </>}
            </CardContent>
          </Card>
          );
        })}
      </div>
    </section>
  );
}
