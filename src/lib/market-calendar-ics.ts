/** The shown events as an .ics file: all-day entries, nothing about the reader. */
import { addDays } from "@/lib/results-calendar";
import type { Entry } from "@/lib/market-calendar";

const SITE = "https://www.sphpnp.com";
const LINE_BYTES = 75;

const escapeText = (s: string) => s.replace(/\\/g, "\\\\").replace(/([,;])/g, "\\$1").replace(/\r?\n|\r/g, "\\n");
const compact = (date: string) => date.replace(/-/g, "");

/** RFC 5545: a line holds at most 75 bytes; the rest goes on lines that start with a space. */
function fold(line: string): string {
  const encoder = new TextEncoder();
  const out: string[] = [];
  let part = "";
  let bytes = 0;
  for (const char of line) {
    const size = encoder.encode(char).length;
    if (bytes + size > LINE_BYTES) {
      out.push(part);
      part = " ";
      bytes = 1;
    }
    part += char;
    bytes += size;
  }
  return [...out, part].join("\r\n");
}

function event(e: Entry, stamp: string): string[] {
  return [
    "BEGIN:VEVENT",
    `UID:${encodeURIComponent(`${e.id}|${e.date}`)}@sphpnp.com`,
    `DTSTAMP:${stamp}`,
    `DTSTART;VALUE=DATE:${compact(e.date)}`,
    `DTEND;VALUE=DATE:${compact(addDays(e.date, 1))}`,
    `SUMMARY:${escapeText(`${e.name}: ${e.text}${e.estimated ? " (expected date)" : ""}`)}`,
    ...(e.href ? [`URL:${SITE}${e.href}`] : []),
    "TRANSP:TRANSPARENT",
    "END:VEVENT",
  ];
}

export function toIcs(entries: readonly Entry[], now: Date): string {
  const stamp = `${now.toISOString().slice(0, 19).replace(/[-:]/g, "")}Z`;
  const lines = ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//sphpnp.com//Market calendar//EN", "CALSCALE:GREGORIAN", ...entries.flatMap((e) => event(e, stamp)), "END:VCALENDAR"];
  return `${lines.map(fold).join("\r\n")}\r\n`;
}
