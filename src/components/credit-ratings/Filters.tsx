import { Button } from "@/components/ui/button";
import type { ActionFilter } from "@/lib/credit-rating-changes";

const ACTIONS: [ActionFilter, string][] = [
  ["all", "All actions"], ["raised", "Raised"], ["lowered", "Lowered"], ["revised", "All revised"],
  ["reaffirmed", "Reaffirmed"], ["assigned", "New (assigned)"], ["withdrawn", "Withdrawn"],
];
const field = "min-h-11 w-full rounded-md border border-input bg-background px-3 text-sm";

type Props = {
  action: ActionFilter; onAction: (v: ActionFilter) => void;
  agency: string; agencies: readonly string[]; onAgency: (v: string) => void;
  company: string; onCompany: (v: string) => void;
};

export default function Filters({ action, onAction, agency, agencies, onAgency, company, onCompany }: Props) {
  return (
    <div className="mt-4 space-y-3">
      <div role="group" aria-label="What the agency did" className="flex flex-wrap gap-2">
        {ACTIONS.map(([v, text]) => <Button key={v} variant={v === action ? "default" : "outline"} aria-pressed={v === action} className="min-h-11" onClick={() => onAction(v)}>{text}</Button>)}
      </div>
      <div className="flex flex-col gap-3 sm:flex-row">
        <select value={agency} onChange={(e) => onAgency(e.target.value)} aria-label="Rating agency" className={`${field} sm:w-80`}>
          <option value="">All agencies</option>
          {agencies.map((a) => <option key={a} value={a} translate="no">{a}</option>)}
        </select>
        <input type="search" value={company} onChange={(e) => onCompany(e.target.value)} aria-label="Search by company name or symbol" placeholder="Search a company" className={`${field} sm:ml-auto sm:w-72`} />
      </div>
    </div>
  );
}
