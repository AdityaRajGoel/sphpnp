import { useEffect, useId, useRef, useState, type PointerEvent as ReactPointerEvent, type ReactNode } from "react";
import { Link } from "react-router-dom";
import { Info } from "lucide-react";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { getTerm } from "@/lib/glossary";
import { termIdFor } from "@/lib/term-aliases";

const HOVER_CLOSE_MS = 120;
/** A mouse must stop moving on the word this long before the definition opens. */
const HOVER_OPEN_MS = 350;
/** Moves this soon after a scroll are the page sliding under a still mouse, not the reader aiming. */
const SCROLL_QUIET_MS = 300;

// One listener for every Term. Capture catches scrolling inside panels too; Lenis scrolls the window.
let lastScrollAt = -Infinity;
if (typeof window !== "undefined") {
  window.addEventListener("scroll", () => { lastScrollAt = Date.now(); }, { capture: true, passive: true });
}
const justScrolled = () => Date.now() - lastScrollAt < SCROLL_QUIET_MS;
// Where the mouse was at its previous move. Window listeners run after React's own (which sit on
// the app root), so a Term's handler still sees the position from before the current move.
let lastPointer = { x: Number.NaN, y: Number.NaN };
if (typeof window !== "undefined") {
  window.addEventListener("pointermove", (e) => { lastPointer = { x: e.clientX, y: e.clientY }; }, { passive: true });
}

type TermProps = {
  id: string;
  children: ReactNode;
  /** Show the small (i) after the word. Off for TermInfo, whose whole label is the icon. */
  icon?: boolean;
};

/**
 * Jargon with a plain-English definition on hover, focus or tap, marked with a small (i)
 * so readers can see which words explain themselves.
 * An id that is not in the glossary renders the children unchanged.
 */
export function Term({ id, children, icon = true }: TermProps) {
  const entry = getTerm(id);
  const descId = useId();
  const [open, setOpen] = useState(false);
  const closeTimer = useRef<ReturnType<typeof setTimeout>>();
  const openTimer = useRef<ReturnType<typeof setTimeout>>();
  const content = useRef<HTMLDivElement>(null);

  useEffect(() => () => { clearTimeout(closeTimer.current); clearTimeout(openTimer.current); }, []);
  if (!entry) return <>{children}</>;

  const show = () => {
    clearTimeout(closeTimer.current);
    clearTimeout(openTimer.current);
    setOpen(true);
  };
  // Hover opens only once the mouse has moved onto the word and then stopped: every real move
  // restarts the wait, so sweeping across (however slowly) or scrolling past never opens it.
  // Click, tap and keyboard (show) open at once.
  const showAfterRest = (e: ReactPointerEvent) => {
    if (e.pointerType !== "mouse" || open) return;
    clearTimeout(closeTimer.current);
    clearTimeout(openTimer.current);
    // A move to the same spot is the browser's own, sent when the page scrolls under the pointer.
    // (Position, not movementX: some browsers and automation report movement as 0 for real moves.)
    const still = e.clientX === lastPointer.x && e.clientY === lastPointer.y;
    if (still || justScrolled()) return;
    openTimer.current = setTimeout(() => { if (!justScrolled()) setOpen(true); }, HOVER_OPEN_MS);
  };
  const hideSoon = () => {
    clearTimeout(openTimer.current);
    clearTimeout(closeTimer.current);
    closeTimer.current = setTimeout(() => setOpen(false), HOVER_CLOSE_MS);
  };

  return (
    <Popover open={open} onOpenChange={(next) => { if (!next) setOpen(false); }}>
      <PopoverTrigger asChild>
        <button
          type="button"
          aria-describedby={descId}
          onClick={show}
          onFocus={show}
          onKeyDown={(e) => {
            // Enter/Space move focus into the popover so keyboard users can reach "Learn more".
            if (e.key !== "Enter" && e.key !== " ") return;
            e.preventDefault();
            show();
            requestAnimationFrame(() => content.current?.querySelector<HTMLElement>("a")?.focus());
          }}
          onBlur={(e) => { if (!content.current?.contains(e.relatedTarget as Node | null)) setOpen(false); }}
          onPointerMove={showAfterRest}
          onPointerLeave={(e) => { if (e.pointerType === "mouse") hideSoon(); }}
          className="tap-area cursor-help rounded-sm bg-transparent p-0 text-inherit underline decoration-dotted decoration-muted-foreground/70 underline-offset-4 hover:decoration-foreground focus-visible:outline focus-visible:outline-2 focus-visible:outline-ring"
        >
          {children}
          {icon && <Info aria-hidden className="ml-0.5 inline size-[0.8em] align-[-0.05em] text-muted-foreground" />}
        </button>
      </PopoverTrigger>
      <span id={descId} className="sr-only">{entry.short}</span>
      <PopoverContent
        ref={content}
        role="note"
        side="top"
        className="w-64 p-3 text-sm"
        onOpenAutoFocus={(e) => e.preventDefault()}
        onPointerEnter={show}
        onPointerLeave={hideSoon}
        onBlur={(e) => {
          const next = e.relatedTarget as Node | null;
          if (!content.current?.contains(next) && !(next instanceof HTMLElement && next.getAttribute("aria-describedby") === descId)) setOpen(false);
        }}
      >
        <p className="font-semibold">{entry.term}</p>
        <p className="mt-1 text-muted-foreground">{entry.short}</p>
        <Link to={`/learn/glossary#${entry.id}`} className="mt-2 inline-block text-xs font-medium text-primary underline underline-offset-2">
          Learn more
        </Link>
      </PopoverContent>
    </Popover>
  );
}

/** A one-line muted caption for a section header: "What this shows: ...". */
export function SectionExplainer({ children, className = "" }: { children: ReactNode; className?: string }) {
  return (
    <p className={`text-sm text-muted-foreground ${className}`}>
      <span className="font-medium text-foreground/80">What this shows:</span> {children}
    </p>
  );
}

/** An (i) icon that opens the same definition: for sortable column headers, where the label itself is already a button. */
export function TermInfo({ id }: { id: string }) {
  const entry = getTerm(id);
  if (!entry) return null;
  return (
    <Term id={id} icon={false}>
      <Info aria-hidden className="inline size-3.5 align-[-2px] text-muted-foreground" />
      <span className="sr-only">What is {entry.term}</span>
    </Term>
  );
}

/**
 * A label that explains itself when it is a known finance term ("P/E Ratio", "Lot size"),
 * and renders unchanged otherwise. For <dt> and <th> labels shared across many pages.
 * Do not use inside a link or button: the definition is itself a button.
 */
export function AutoTerm({ children }: { children: ReactNode }) {
  const id = typeof children === "string" ? termIdFor(children) : undefined;
  return id ? <Term id={id}>{children}</Term> : <>{children}</>;
}
