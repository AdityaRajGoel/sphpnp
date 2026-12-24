import { useEffect, useState } from "react";
import { Info } from "lucide-react";
import { Link } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { BRAND } from "@/config/brand";
import { isPrerender } from "@/lib/prerender";

/** SEBI's site, where the 16 Dec 2026 advisory and press release 75/2026 (23 Nov 2026) are published. */
const SEBI_SITE = "https://www.sebi.gov.in/";

/** The anchor the home page links to: the notice near the top of each IPO page. */
const GMP_NOTICE_ID = "gmp-notice";

const HEADING = "No GMP is published on this site";

const POINTS = [
  "On 16 December 2026 SEBI advised registered intermediaries, and the agents acting for them, not to publish grey market premium (GMP) or related information. NSE sent the advisory to its members on 23 December 2026.",
  "This site therefore shows no GMP for any IPO, whether upcoming, open, closed or already listed. The GMP history that used to be on these pages has been removed, and no new figures are collected.",
  "GMP is an unofficial, unregulated figure. It does not come from NSE, BSE or the issuer, and it is not a guide to the listing price or to returns.",
  `${BRAND.name} is an Authorised Person of Shri Parasram Holdings and is not registered with SEBI as a Research Analyst or Investment Adviser.`,
];

/** The GMP notice, persistent near the top of the IPO pages. */
export default function GmpNotice({ className = "" }: { className?: string }) {
  return (
    <aside
      id={GMP_NOTICE_ID}
      aria-label="About grey market premium"
      className={`scroll-mt-[calc(var(--sticky-top,4rem)+1rem)] rounded-xl border border-border bg-card p-4 text-sm text-foreground ${className}`}
    >
      <p className="flex items-start gap-2 font-semibold">
        <Info className="mt-0.5 h-4 w-4 shrink-0 text-muted-foreground" aria-hidden="true" />
        {HEADING}
      </p>
      <ul className="mt-2 list-disc space-y-1 pl-5 leading-relaxed">
        {POINTS.map((point) => <li key={point}>{point}</li>)}
      </ul>
      <p className="mt-2 text-muted-foreground">
        Read the RHP before you decide, and apply only through a SEBI-registered intermediary (ASBA or UPI). The advisory is on{" "}
        <a href={SEBI_SITE} target="_blank" rel="noopener noreferrer" className="underline underline-offset-2 hover:text-foreground">SEBI's website</a>.
      </p>
    </aside>
  );
}

/** The one-line form for pages without the full notice: the home page's IPO board. */
export function GmpWithheldLine({ className = "" }: { className?: string }) {
  return (
    <span className={className}>
      Following SEBI's advisory of 16 December 2026, no GMP is published on this site.{" "}
      <Link to={`/ipo#${GMP_NOTICE_ID}`} className="font-semibold underline underline-offset-4">Read the notice</Link>
    </span>
  );
}

/** Bump to show the popup again to everyone. */
const SEEN_KEY = "gmp-sebi-advisory-2026-12-16";

/**
 * A one-time popup on the IPO pages saying why GMP is gone. Shown once per
 * browser and remembered; never in the prerender, so it is not baked into the
 * static HTML. Storage can throw (Safari private mode, blocked site data): the
 * popup then simply shows, and closing it still works for the visit.
 */
export function GmpAdvisoryDialog() {
  const [open, setOpen] = useState(false);

  useEffect(() => {
    if (isPrerender()) return;
    try {
      if (window.localStorage.getItem(SEEN_KEY)) return;
    } catch {
      // No storage: show it, and it cannot be remembered.
    }
    setOpen(true);
  }, []);

  const close = (next: boolean) => {
    if (next) return;
    setOpen(false);
    try {
      window.localStorage.setItem(SEEN_KEY, new Date().toISOString());
    } catch {
      // Not remembered; it shows again next visit.
    }
  };

  return (
    <Dialog open={open} onOpenChange={close}>
      <DialogContent className="max-w-lg">
        <DialogHeader>
          <DialogTitle>{HEADING}</DialogTitle>
          <DialogDescription>
            These pages no longer show grey market premium (GMP).
          </DialogDescription>
        </DialogHeader>
        <ul className="list-disc space-y-1.5 pl-5 text-sm leading-relaxed">
          {POINTS.map((point) => <li key={point}>{point}</li>)}
        </ul>
        <p className="text-xs text-muted-foreground">
          The advisory is on <a href={SEBI_SITE} target="_blank" rel="noopener noreferrer" className="underline underline-offset-2">SEBI's website</a>. Read the RHP before you decide.
        </p>
        <DialogFooter>
          <Button type="button" onClick={() => close(false)} className="bg-secondary text-secondary-foreground hover:bg-secondary/90">I understand</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
