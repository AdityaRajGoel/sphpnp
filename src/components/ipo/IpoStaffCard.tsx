import { UsersRound } from "lucide-react";
import FactsTable from "@/components/world/FactsTable";
import ProspectusSource from "@/components/ipo/ProspectusSource";
import type { Ipo } from "@/lib/ipo";
import { shortDate } from "@/lib/market-data";

const DEPARTMENTS_SHOWN = 8;
const COLUMNS = ["People", "Share"];

/** How many people work for the company and in which departments. */
export default function IpoStaffCard({ ipo }: { ipo: Ipo }) {
  const facts = ipo.company_facts, staff = facts?.staff;
  if (!facts || !staff) return null;
  const rows = staff.departments.map(({ name, count }) => {
    const share = (count / staff.total) * 100;
    return { key: name, name: <span translate="no">{name}</span>, share, cells: [count.toLocaleString("en-IN"), `${share.toFixed(share < 10 ? 1 : 0)}%`] };
  });
  return (
    <section aria-labelledby="ipo-staff-h" className="min-w-0">
      <div className="mb-4 flex items-start gap-2">
        <UsersRound className="mt-0.5 size-5 shrink-0 text-secondary" aria-hidden="true" />
        <div>
          <h2 id="ipo-staff-h" className="text-h3">Who works there</h2>
          <p className="mt-0.5 text-sm text-muted-foreground">
            <span>{`${staff.total.toLocaleString("en-IN")} employees`}</span>{staff.on && <span>{` on ${shortDate(staff.on)}`}</span>}<span>, by department.</span>
          </p>
        </div>
      </div>
      <div className="max-w-3xl"><FactsTable caption="Employees by department" head="Department" columns={COLUMNS} rows={rows} limit={DEPARTMENTS_SHOWN} /></div>
      <p className="mt-3 text-xs text-muted-foreground"><ProspectusSource facts={facts} /></p>
    </section>
  );
}
