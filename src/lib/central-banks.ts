import { CENTRAL_BANKS, type CentralBank, type Meeting } from "@/data/central-bank-meetings";

export type NextDecision = { bank: CentralBank; next: Meeting | null; after: Meeting | null };

/** Each bank's next decision day from `today` (today counts) and the one after. Soonest first, banks with none left last. */
export function nextDecisions(today: string): NextDecision[] {
  const last = "9999";
  return CENTRAL_BANKS.map((bank) => {
    const [next = null, after = null] = bank.dates.filter((d) => d.date >= today);
    return { bank, next, after };
  }).sort((a, b) => (a.next?.date ?? last).localeCompare(b.next?.date ?? last));
}

export type Decision = Meeting & { bank: CentralBank };

export const decisionsBetween = (from: string, to: string): Decision[] =>
  CENTRAL_BANKS.flatMap((bank) => bank.dates.filter((d) => d.date >= from && d.date <= to).map((d) => ({ ...d, bank })))
    .sort((a, b) => a.date.localeCompare(b.date));
