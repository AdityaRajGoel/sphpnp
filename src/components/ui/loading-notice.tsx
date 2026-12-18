import { useEffect, useState } from "react";
import { Loader2 } from "lucide-react";
import { cn } from "@/lib/utils";

/** After these waits the message changes, so a slow load still reads as working. */
const SLOW_AFTER_MS = 4000;
const VERY_SLOW_AFTER_MS = 12000;

interface LoadingNoticeProps {
  /** What is loading, as the reader would say it: "Loading Reliance Industries". */
  label: string;
  /** Shown after a few seconds. Defaults to a generic "still fetching" line. */
  slowHint?: string;
  className?: string;
}

/**
 * A visible "this is loading" line to sit above skeletons on pages whose data
 * takes seconds to arrive. Skeletons alone looked like an empty page.
 */
export function LoadingNotice({ label, slowHint, className }: LoadingNoticeProps) {
  const [elapsed, setElapsed] = useState(0);

  useEffect(() => {
    const started = Date.now();
    const id = window.setInterval(() => setElapsed(Date.now() - started), 1000);
    return () => window.clearInterval(id);
  }, []);

  const hint =
    elapsed >= VERY_SLOW_AFTER_MS
      ? "Taking longer than usual. It is still loading, please hang on."
      : elapsed >= SLOW_AFTER_MS
        ? slowHint ?? "Fetching the latest data. This can take a few seconds."
        : null;

  return (
    <div role="status" aria-live="polite" className={cn("rounded-xl border border-border bg-card px-4 py-3", className)}>
      <div className="flex items-center gap-3">
        <Loader2 className="h-5 w-5 shrink-0 animate-spin text-secondary motion-reduce:animate-none" aria-hidden="true" />
        <div className="min-w-0">
          <p className="text-sm font-semibold text-foreground">{label}…</p>
          {hint && <p className="text-xs text-muted-foreground">{hint}</p>}
        </div>
      </div>
      <div className="loading-bar mt-3" aria-hidden="true" />
    </div>
  );
}
