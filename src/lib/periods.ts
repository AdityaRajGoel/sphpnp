/** The spans a gainers or losers list can cover. */
export const PERIODS = [
  { id: "1d", label: "1 day", over: "today" },
  { id: "1w", label: "1 week", over: "over a week" },
  { id: "1m", label: "1 month", over: "over a month" },
  { id: "3m", label: "3 months", over: "over three months" },
  { id: "6m", label: "6 months", over: "over six months" },
  { id: "1y", label: "1 year", over: "over a year" },
] as const;
export type Period = (typeof PERIODS)[number]["id"];

export const isPeriod = (value: string | null): value is Period => PERIODS.some((p) => p.id === value);
export const overPeriod = (period: Period): string => PERIODS.find((p) => p.id === period)!.over;
