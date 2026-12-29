import { rangeText, type Totals } from "@/lib/results-season";

/** The one company that moved a sector's net profit most. Split so the words translate and the ticker does not. */
export default function TopChange({ top }: { top: NonNullable<Totals["top"]> }) {
  return (
    <>
      <span>Largest single change:</span>{" "}<span translate="no">{top.symbol}</span>{", "}<span>{rangeText(top.before, top.now)}</span>
    </>
  );
}
