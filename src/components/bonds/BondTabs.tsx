import TabRow from "@/components/TabRow";
import { BOND_SECTIONS, GOLD_PATH, bondPath } from "@/lib/bond-sections";

const TABS = [{ label: "Overview", href: "/bonds" }, ...BOND_SECTIONS.map((s) => ({ label: s.label, href: bondPath(s) })), { label: "Gold bonds", href: GOLD_PATH }];

/** The bond pages, one tap from each other. */
export default function BondTabs() {
  return <TabRow label="Bond pages" tabs={TABS} className="mb-6 border-b" />;
}
