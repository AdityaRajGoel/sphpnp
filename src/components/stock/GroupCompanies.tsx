import { useState } from "react";
import { motion } from "motion/react";
import { Card } from "@/components/ui/card";
import SectionHeader from "@/components/ui/section-header";
import CompanyLink from "@/components/stock/CompanyLink";
import FilingSource from "@/components/stock/FilingSource";
import { groupOf, shortCompanyName, type PageFinder } from "@/lib/company-links";
import type { Filed } from "@/lib/filing-facts";
import { revealSection } from "@/lib/motion";
import type { GroupMember, GroupRole } from "../../../supabase/functions/_shared/filing-group";
import type { RelatedParties } from "../../../supabase/functions/_shared/filing-related-parties";

const NAMES_SHOWN = 12;
const ROLES: { role: GroupRole; one: string; many: string }[] = [
  { role: "parent", one: "Parent company", many: "Parent companies" },
  { role: "subsidiary", one: "Subsidiary", many: "Subsidiaries" },
  { role: "associate", one: "Associate", many: "Associates" },
  { role: "joint_venture", one: "Joint venture", many: "Joint ventures" },
];

function Members({ title, members, findPage }: { title: string; members: GroupMember[]; findPage: PageFinder }) {
  const [all, setAll] = useState(false);
  // Companies with a page here first: those are the ones a reader can open.
  const ordered = [...members].sort((a, b) => Number(findPage(b.name) !== null) - Number(findPage(a.name) !== null));
  const shown = all ? ordered : ordered.slice(0, NAMES_SHOWN);
  return (
    <div className="min-w-0">
      <h3 className="text-xs text-muted-foreground">{title}{members.length > 1 && <span className="tabular-nums"> · {members.length}</span>}</h3>
      <ul className="mt-2 flex flex-wrap gap-1.5 text-sm">
        {shown.map((m) => (
          <li key={m.name} className="rounded-lg border px-2.5 py-1.5"><CompanyLink href={findPage(m.name)}>{shortCompanyName(m.name)}</CompanyLink></li>
        ))}
      </ul>
      {members.length > NAMES_SHOWN && (
        <button type="button" aria-expanded={all} onClick={() => setAll(!all)} className="mt-1 min-h-11 text-sm font-medium text-secondary underline-offset-2 hover:underline md:min-h-0">
          {all ? "Show fewer" : `Show all ${members.length}`}
        </button>
      )}
    </div>
  );
}

/** Who owns the company, and which companies it owns or shares in, as its own filing names them. */
export default function GroupCompanies({ filing, findPage }: { filing: Filed<RelatedParties> | null; findPage: PageFinder }) {
  const members = groupOf(filing);
  if (!filing || members.length === 0) return null;
  return (
    <motion.section {...revealSection} aria-labelledby="group-heading">
      <SectionHeader compact id="group-heading" title="Group companies" className="mb-4"
        description="Its parent, subsidiaries, associates and joint ventures, as the company itself describes them." />
      <Card className="space-y-5 p-4 sm:p-5">
        {ROLES.map(({ role, one, many }) => {
          const own = members.filter((m) => m.role === role);
          return own.length > 0 && <Members key={role} title={own.length === 1 ? one : many} members={own} findPage={findPage} />;
        })}
      </Card>
      <FilingSource filing={filing}>Only companies it dealt with in the half year are named there, so others may exist.</FilingSource>
    </motion.section>
  );
}
