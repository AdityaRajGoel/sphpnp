import type { ButtonHTMLAttributes } from "react";
import { motion } from "motion/react";
import { DURATION, EASE_IN_OUT } from "@/lib/motion";

/**
 * One look for the hand-rolled segmented controls (the chart range pickers and
 * the quarterly/annual switch), which had grown three different recipes.
 *
 * Markup: a <div role="group" aria-label> of <button aria-pressed>. A tablist
 * would promise arrow-key roving these controls do not need.
 *
 * The selected segment is solid green: the white pill on the muted track it
 * replaces measured 1.07:1 against the track, under the 3:1 a state needs.
 * The track's 4px padding is also what keeps the focus outline (2px, 2px
 * offset) from being clipped when the track scrolls sideways.
 */
export const segmentTrack = "inline-flex max-w-full shrink-0 gap-0.5 overflow-x-auto rounded-md bg-muted p-1";

export const segmentItem = (selected: boolean): string =>
  [
    "shrink-0 rounded-sm px-3 py-2.5 text-xs font-semibold md:py-1.5",
    "transition-[transform,background-color,color] duration-fast ease-out active:scale-[0.97]",
    selected ? "bg-secondary text-secondary-foreground " : "text-muted-foreground hover:bg-background hover:text-foreground",
  ].join(" ");

type SegmentProps = Omit<ButtonHTMLAttributes<HTMLButtonElement>, "type"> & {
  selected: boolean;
  /** Unique per control (useId); the selected pill slides between segments sharing it. */
  group: string;
};

/**
 * A segment whose selected pill slides to it (motion `layoutId`, transform
 * only) instead of swapping colour. Reduced motion makes the move instant via
 * the app's MotionConfig. Drop-in for `<button className={segmentItem(sel)}>`.
 */
export function Segment({ selected, group, className = "", children, ...props }: SegmentProps) {
  return (
    <button
      {...props}
      type="button"
      aria-pressed={selected}
      className={`relative ${segmentItem(selected).replace("bg-secondary ", "")} ${className}`}
    >
      {selected && (
        <motion.span
          layoutId={`segment-${group}`}
          className="absolute inset-0 rounded-sm bg-secondary"
          transition={{ duration: DURATION.base, ease: EASE_IN_OUT }}
        />
      )}
      <span className="relative">{children}</span>
    </button>
  );
}
