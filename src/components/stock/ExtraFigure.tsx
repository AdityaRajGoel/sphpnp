/** A small labelled figure for the trading cards of a stock page. */
export const ExtraFigure = ({ label, value, note }: { label: string; value: string; note?: string }) => (
  <div className="min-w-0 rounded-xl bg-muted/60 px-3 py-2.5">
    <dt className="text-xs text-muted-foreground">{label}</dt>
    <dd className="mt-0.5 font-mono text-sm font-medium tabular-nums">{value}</dd>
    {note && <dd className="text-xs text-muted-foreground">{note}</dd>}
  </div>
);
