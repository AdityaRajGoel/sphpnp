const inUtc = (iso: string, options: Intl.DateTimeFormatOptions) => new Date(`${iso}T00:00:00Z`).toLocaleDateString("en-IN", { ...options, timeZone: "UTC" });
export const weekdayShort = (iso: string) => inUtc(iso, { weekday: "short" });
export const dayMonth = (iso: string) => inUtc(iso, { day: "numeric", month: "short" });
export const longDay = (iso: string) => inUtc(iso, { weekday: "long", day: "numeric", month: "long", year: "numeric" });
export const dayId = (iso: string) => `day-${iso}`;
