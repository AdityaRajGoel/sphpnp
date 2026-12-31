export const fullDate = (iso: string): string =>
  new Date(`${iso.slice(0, 10)}T00:00:00Z`).toLocaleDateString("en-IN", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" });

/** A colour for a price change, and for nothing else: dearer food or more cars is not good or bad here. The sign or a word is always written beside it. */
export const tone = (change: number | null): string =>
  change === null || change === 0 ? "text-muted-foreground" : change > 0 ? "text-gain" : "text-destructive";
