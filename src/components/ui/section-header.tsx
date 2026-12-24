import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

type SectionHeaderProps = {
  eyebrow?: string;
  title: ReactNode;
  /** One grey line under the title. */
  description?: ReactNode;
  as?: "h1" | "h2" | "h3";
  id?: string;
  /** Right-hand slot, e.g. a "See all" link. */
  action?: ReactNode;
  /** Denser pages (data hubs, stock sections): h3-sized title instead of the display h2. */
  compact?: boolean;
  className?: string;
};

/** Eyebrow, heading and a one-line grey descriptor: the opening of every luxe section. */
export default function SectionHeader({ eyebrow, title, description, as: Tag = "h2", id, action, compact, className }: SectionHeaderProps) {
  return (
    <div className={cn("flex flex-wrap items-end justify-between gap-x-8 gap-y-3", className)}>
      <div className="min-w-0 max-w-2xl">
        {eyebrow && <p className="text-eyebrow mb-2">{eyebrow}</p>}
        {/* Not through cn() when compact: tailwind-merge reads text-h3 as a colour and drops it beside text-foreground. */}
        <Tag id={id} className={compact ? "text-h3" : cn("text-h2", "text-foreground")}>{title}</Tag>
        {description && <p className={cn("mt-1.5 text-muted-foreground", compact ? "text-sm sm:text-[0.9375rem]" : "text-base sm:text-[1.0625rem]")}>{description}</p>}
      </div>
      {action && <div className="min-w-0 max-w-full sm:shrink-0">{action}</div>}
    </div>
  );
}
