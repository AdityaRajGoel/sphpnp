import type { IpoPageSection } from "@/lib/ipo";

/** Pixels, measured on a half-width card at 1440px. Only their proportions matter. */
const HEADING = 60;
const ROW = 41;
const LINE = 23;
const VALUE_CHARS = 38;
const PROSE_CHARS = 72;
/** Two cards share a row when their heights are this close: the shorter one's spare space is then about two rows. */
const CLOSE = 90;

/** Wide tables and long prose need the whole width. */
export const isWideSection = (section: IpoPageSection): boolean =>
  section.tables.some((rows) => (rows[0]?.length ?? 0) >= 4) || section.lines.join(" ").length > 400;

const linesFor = (text: string, chars: number) => Math.max(1, Math.ceil(text.length / chars));

/** About how tall a section is on a half-width card. */
export function sectionHeight(section: IpoPageSection): number {
  const rows = section.tables.flat().reduce((sum, row) => sum + ROW + (Math.max(...row.map((cell) => linesFor(cell, VALUE_CHARS)), 1) - 1) * LINE, 0);
  const prose = section.lines.reduce((sum, line) => sum + linesFor(line, PROSE_CHARS) * LINE + 8, 0);
  return HEADING + rows + prose;
}

/**
 * The sections as rows, in the order the page gave them: two narrow neighbours of about the
 * same height share a row, every other section has one to itself. A fixed two-column grid put
 * an 18-row table beside a 7-row one and left 400px or more blank under the short card.
 * `hasChart` sections keep a row too: the drawing makes them taller than their table says.
 */
export function layoutSections(sections: IpoPageSection[], hasChart: (section: IpoPageSection) => boolean = () => false): IpoPageSection[][] {
  const alone = (section: IpoPageSection) => isWideSection(section) || hasChart(section);
  const rows: IpoPageSection[][] = [];
  let i = 0;
  while (i < sections.length) {
    const [section, next] = [sections[i], sections[i + 1]];
    const pair = next !== undefined && !alone(section) && !alone(next) && Math.abs(sectionHeight(section) - sectionHeight(next)) <= CLOSE;
    rows.push(pair ? [section, next] : [section]);
    i += pair ? 2 : 1;
  }
  return rows;
}
