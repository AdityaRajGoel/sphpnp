import { useEffect, useState } from "react";
import { Info } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { isPrerender } from "@/lib/prerender";

/** SEBI's press releases; the advisory is PR 75/2026 of 23 Nov 2026. */
const SEBI_PRESS_RELEASES = "https://www.sebi.gov.in/sebiweb/home/HomeAction.do?doListing=yes&sid=6&ssid=23";

/**
 * Why no GMP appears for an issue that has not listed, and SEBI's guidance to
 * investors - shown wherever the IPO catalogue is. `compact` is the one-line
 * form for tight spots (the compare dialog, the home board).
 */
export default function GmpNotice({ compact = false, className = "" }: { compact?: boolean; className?: string }) {
  if (compact) {
    return (
      <p className={`text-xs text-muted-foreground ${className}`}>
        GMP is not published for issues that have not listed, following SEBI's advisory of 23 Nov 2026. It is unofficial and unregulated, and no guide to listing price or returns.
      </p>
    );
  }
  return (
    <aside aria-label="SEBI advisory on grey market premium" className={`rounded-xl border border-amber-500/40 bg-amber-500/10 p-4 text-sm text-foreground ${className}`}>
      <p className="flex items-start gap-2 font-semibold">
        <Info className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
        We do not publish grey market premium (GMP) for upcoming IPOs.
      </p>
      <p className="mt-2 leading-relaxed">
        SEBI's advisory of 23 Nov 2026 (<a href={SEBI_PRESS_RELEASES} target="_blank" rel="noopener noreferrer" className="font-medium underline underline-offset-2">press release 75/2026</a>) asks registered intermediaries and market participants not to publish or circulate GMP for issues that have not listed. As an Authorised Person of a SEBI-registered stockbroker, we follow it: GMP is withheld until an issue lists, and kept after that only as a historical record beside the actual listing price.
      </p>
      <ul className="mt-2 list-disc space-y-1 pl-5 leading-relaxed">
        <li>GMP is an unofficial, unverified and unregulated figure. It is not an indicator of the listing price or of returns.</li>
        <li>GMP-linked deals happen outside the regulated market, with no investor protection, exchange grievance redressal or SEBI recourse.</li>
        <li>Apply only through SEBI-registered intermediaries (ASBA or UPI), and read the RHP before you decide.</li>
      </ul>
    </aside>
  );
}

/** Bump to show the popup again to everyone, e.g. if SEBI follows the advisory with a circular. */
const SEEN_KEY = "sebi-gmp-advisory-2026-11";

/**
 * A one-time popup on the IPO pages about SEBI's GMP advisory. Shown once per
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
          <DialogTitle>No grey market premium for upcoming IPOs</DialogTitle>
          <DialogDescription>
            SEBI's advisory of 23 Nov 2026 (press release 75/2026) asks registered intermediaries and market participants not to publish or circulate GMP for IPOs that have not listed.
          </DialogDescription>
        </DialogHeader>
        <ul className="list-disc space-y-1.5 pl-5 text-sm leading-relaxed">
          <li>We no longer show GMP, or listing estimates based on it, for upcoming, open or closed issues. A listed issue keeps its recorded GMP only as history beside its actual listing price.</li>
          <li>GMP is unofficial, unverified and unregulated: no guide to the listing price or to returns.</li>
          <li>GMP-linked deals sit outside the regulated market, with no investor protection or grievance redressal.</li>
          <li>In its place: subscription, the issue breakdown, the company's financials and points to check against the RHP.</li>
        </ul>
        <p className="text-xs text-muted-foreground">
          See <a href={SEBI_PRESS_RELEASES} target="_blank" rel="noopener noreferrer" className="underline underline-offset-2">SEBI's press releases</a>. Information only, not investment advice.
        </p>
        <DialogFooter>
          <Button type="button" onClick={() => close(false)} className="bg-secondary text-secondary-foreground hover:bg-secondary/90">I understand</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
