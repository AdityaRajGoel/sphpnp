import { useEffect, useId, useRef, useState, type PointerEvent as ReactPointerEvent, type ReactNode } from "react";
import { Link } from "react-router-dom";
import { Info } from "lucide-react";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { getTerm } from "@/lib/glossary";
import { termIdFor, type TermContext } from "@/lib/term-aliases";

const HOVER_CLOSE_MS = 120;
/** A mouse must stop moving on the word this long before the definition opens. */
const HOVER_OPEN_MS = 350;
/** Moves this soon after a scroll are the page sliding under a still mouse, not the reader aiming. */
const SCROLL_QUIET_MS = 300;
/** Room kept around the definition: it never opens under the sticky site header or against the screen edge. */
const EDGE_GAP_PX = 8;

/** How far down the sticky site header reaches right now (Header publishes --sticky-top). */
const stickyTop = (): number => {
  if (typeof window === "undefined") return 0;
  const px = parseFloat(getComputedStyle(document.documentElement).getPropertyValue("--sticky-top"));
  return Number.isFinite(px) ? Math.max(0, px) : 0;
};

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
  // Opened by a click, tap or the keyboard: it stays until dismissed, and the mouse leaving does not close it.
  const pinned = useRef(false);
  // A press is under way: the focus it brings is the click's, not the keyboard's.
  const pressing = useRef(false);

  useEffect(() => () => { clearTimeout(closeTimer.current); clearTimeout(openTimer.current); }, []);
  if (!entry) return <>{children}</>;

  const clearTimers = () => {
    clearTimeout(closeTimer.current);
    clearTimeout(openTimer.current);
  };
  const pin = () => {
    clearTimers();
    pinned.current = true;
    setOpen(true);
  };
  const close = () => {
    clearTimers();
    pinned.current = false;
    setOpen(false);
  };
  // Hover opens only once the mouse has moved onto the word and then stopped: every real move
  // restarts the wait, so sweeping across (however slowly) or scrolling past never opens it.
  // Click, tap and keyboard (pin) open at once.
  const showAfterRest = (e: ReactPointerEvent) => {
    if (e.pointerType !== "mouse" || open) return;
    clearTimers();
    // A move to the same spot is the browser's own, sent when the page scrolls under the pointer.
    // (Position, not movementX: some browsers and automation report movement as 0 for real moves.)
    const still = e.clientX === lastPointer.x && e.clientY === lastPointer.y;
    if (still || justScrolled()) return;
    openTimer.current = setTimeout(() => { if (!justScrolled()) setOpen(true); }, HOVER_OPEN_MS);
  };
  const hideSoon = () => {
    if (pinned.current) return;
    clearTimers();
    closeTimer.current = setTimeout(() => setOpen(false), HOVER_CLOSE_MS);
  };

  return (
    <Popover open={open} onOpenChange={(next) => { if (!next) close(); }}>
      <PopoverTrigger asChild>
        <button
          type="button"
          aria-describedby={descId}
          onPointerDown={() => { pressing.current = true; }}
          onPointerCancel={() => { pressing.current = false; }}
          // preventDefault stops Radix's own toggle, which ran after this one: a click used to
          // open the definition on focus and shut it again on the same click, and a click after
          // hovering closed what the hover had just opened. Now a click opens and keeps it
          // (pinning a hover-opened one); a second click closes it.
          onClick={(e) => {
            e.preventDefault();
            pressing.current = false;
            if (open && pinned.current) close();
            else pin();
          }}
          // Keyboard focus opens it; the focus a mouse press or tap brings is left to the click.
          onFocus={() => {
            const fromPress = pressing.current;
            pressing.current = false;
            if (!fromPress) pin();
          }}
          onKeyDown={(e) => {
            // Enter/Space move focus into the popover so keyboard users can reach "Learn more".
            if (e.key !== "Enter" && e.key !== " ") return;
            e.preventDefault();
            pin();
            requestAnimationFrame(() => content.current?.querySelector<HTMLElement>("a")?.focus());
          }}
          onBlur={(e) => { if (!content.current?.contains(e.relatedTarget as Node | null)) close(); }}
          onPointerMove={showAfterRest}
          onPointerLeave={(e) => { if (e.pointerType === "mouse") hideSoon(); }}
          className="term-hit cursor-help rounded-sm bg-transparent p-0 text-inherit underline decoration-dotted decoration-muted-foreground/70 underline-offset-4 hover:decoration-foreground focus-visible:outline focus-visible:outline-2 focus-visible:outline-ring"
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
        collisionPadding={{ top: stickyTop() + EDGE_GAP_PX, right: EDGE_GAP_PX, bottom: EDGE_GAP_PX, left: EDGE_GAP_PX }}
        className="w-64 max-w-[calc(100vw-1rem)] p-3 text-sm"
        onOpenAutoFocus={(e) => e.preventDefault()}
        onPointerEnter={clearTimers}
        onPointerLeave={hideSoon}
        onBlur={(e) => {
          const next = e.relatedTarget as Node | null;
          if (!content.current?.contains(next) && !(next instanceof HTMLElement && next.getAttribute("aria-describedby") === descId)) close();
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
export function AutoTerm({ children, context }: { children: ReactNode; context?: TermContext }) {
  const id = typeof children === "string" ? termIdFor(children, context) : undefined;
  return id ? <Term id={id}>{children}</Term> : <>{children}</>;
}
