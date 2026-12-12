import { ExternalLink } from "lucide-react";
import type { TimelineLink } from "@/lib/news-filings";

const CHIP = "inline-flex min-h-11 items-center gap-1 rounded-pill border border-border px-2.5 text-xs font-semibold text-secondary transition-colors hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring md:min-h-7";

/** The links of one filing: PDF, XBRL or the original page, each opening the source in a new tab. */
export default function LinkChips({ links, subject }: { links: TimelineLink[]; subject: string }) {
  if (links.length === 0) return null;
  return (
    <span className="flex flex-wrap items-center gap-1.5">
      {links.map((l) => (
        <a key={l.url} href={l.url} target="_blank" rel="noopener noreferrer nofollow" aria-label={`${l.label === "Read" ? "Read" : `Open ${l.label}`}: ${subject}`} className={CHIP}>
          {l.label}<ExternalLink className="h-3 w-3" aria-hidden="true" />
        </a>
      ))}
    </span>
  );
}
