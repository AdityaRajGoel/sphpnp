import { useEffect, useState } from "react";
import { Info } from "lucide-react";
import { Link } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { BRAND } from "@/config/brand";
import { isPrerender } from "@/lib/prerender";

/** SEBI's press releases; the caution on grey-market premium is PR 75/2026 of 23 Nov 2026. */
const SEBI_PRESS_RELEASES = "https://www.sebi.gov.in/sebiweb/home/HomeAction.do?doListing=yes&sid=6&ssid=23";

/** The anchor every inline GMP note points at: the notice near the top of each IPO page. */
const GMP_NOTICE_ID = "gmp-notice";

const POINTS = [
  "GMP (grey market premium) is an unofficial, unregulated grey-market indication collected from third-party sources. It is not published by NSE, BSE or the issuer.",
  "It can change quickly, and it can be wrong. It is not a guide to the listing price or to returns.",
  "SEBI has cautioned investors against relying on grey-market premiums (press release 75/2026, 23 Nov 2026).",
  "It is shown for information only and is not a recommendation to apply, buy or sell.",
  `${BRAND.name} is an Authorised Person of Shri Parasram Holdings and is not registered with SEBI as a Research Analyst or Investment Adviser.`,
];

/**
 * The fuller GMP notice: persistent near the top of the IPO pages, and the
 * target of every inline note beside a GMP figure. `compact` is the smaller
 * form for the compare dialog, where the page's notice sits behind the modal.
 */
export default function GmpNotice({ compact = false, className = "" }: { compact?: boolean; className?: string }) {
  return (
    <aside
      id={compact ? undefined : GMP_NOTICE_ID}
      aria-label="About grey market premium"
      className={`scroll-mt-[calc(var(--sticky-top,4rem)+1rem)] rounded-xl border border-border bg-card text-foreground ${compact ? "p-3 text-xs" : "p-4 text-sm"} ${className}`}
    >
      <p className="flex items-start gap-2 font-semibold">
        <Info className="mt-0.5 h-4 w-4 shrink-0 text-muted-foreground" aria-hidden="true" />
        About the GMP figures on this page
      </p>
      <ul className="mt-2 list-disc space-y-1 pl-5 leading-relaxed">
        {POINTS.map((point) => <li key={point}>{point}</li>)}
      </ul>
      {!compact && (
        <p className="mt-2 text-muted-foreground">
          Read the RHP before you decide, and apply only through a SEBI-registered intermediary (ASBA or UPI). See{" "}
          <a href={SEBI_PRESS_RELEASES} target="_blank" rel="noopener noreferrer" className="underline underline-offset-2 hover:text-foreground">SEBI's press releases</a>.
        </p>
      )}
    </aside>
  );
}

/**
 * The short warning that sits beside every GMP figure, visible without hovering.
 * On an IPO page it jumps to the notice above; elsewhere pass `to="/ipo"`.
 * `linked={false}` inside something that is already a link (an IPO card).
 */
export function GmpNote({ to, linked = true, className = "" }: { to?: string; linked?: boolean; className?: string }) {
  const href = `${to ?? ""}#${GMP_NOTICE_ID}`;
  const linkClass = "underline underline-offset-2 hover:text-foreground";
  return (
    <span className={`text-xs font-normal text-muted-foreground ${className}`}>
      Unofficial grey-market figure, not advice.
      {linked && <>{" "}{to ? <Link to={href} className={linkClass}>Read more</Link> : <a href={href} className={linkClass}>Read more</a>}</>}
    </span>
  );
}

/** Bump to show the popup again to everyone. */
const SEEN_KEY = "gmp-warning-2026-12";

/**
 * A one-time popup on the IPO pages about what GMP is and is not. Shown once
 * per browser and remembered; never in the prerender, so it is not baked into
 * the static HTML. Storage can throw (Safari private mode, blocked site data):
 * the popup then simply shows, and closing it still works for the visit.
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
          <DialogTitle>Before you read the GMP figures</DialogTitle>
          <DialogDescription>
            These pages show grey market premium (GMP) for upcoming, open and closed issues, each with a short warning beside it.
          </DialogDescription>
        </DialogHeader>
        <ul className="list-disc space-y-1.5 pl-5 text-sm leading-relaxed">
          {POINTS.map((point) => <li key={point}>{point}</li>)}
        </ul>
        <p className="text-xs text-muted-foreground">
          See <a href={SEBI_PRESS_RELEASES} target="_blank" rel="noopener noreferrer" className="underline underline-offset-2">SEBI's press releases</a>. Read the RHP before you decide.
        </p>
        <DialogFooter>
          <Button type="button" onClick={() => close(false)} className="bg-secondary text-secondary-foreground hover:bg-secondary/90">I understand</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
