import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

type StatTileProps = {
  label: ReactNode;
  value: ReactNode;
  /** A chip or change figure on the label row. */
  badge?: ReactNode;
  /** A <Sparkline> or similar, set beside the value. */
  trailing?: ReactNode;
  className?: string;
};

/** A small raised card: muted label, large Plex Mono value, optional badge and sparkline. */
export default function StatTile({ label, value, badge, trailing, className }: StatTileProps) {
  return (
    <div className={cn("surface rounded-surface border bg-card px-5 py-4", className)}>
      <div className="flex items-center justify-between gap-2 text-[0.8125rem] font-medium text-muted-foreground">
        <span className="min-w-0 truncate">{label}</span>
        {badge}
      </div>
      <div className="mt-2 flex items-end justify-between gap-3">
        <div className="min-w-0 font-mono text-[1.375rem] font-medium leading-tight tracking-[-0.03em] tabular-nums text-foreground sm:text-[1.625rem]">{value}</div>
        {trailing}
      </div>
    </div>
  );
}
