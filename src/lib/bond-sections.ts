import type { BondKind } from "../../supabase/functions/_shared/nse-bonds";

/** The bond pages. Apart from lib/bonds so the router does not load the database client for them. */
export type BondSection = { slug: string; kind: BondKind; label: string; title: string; one: string; about: string };
export const BOND_SECTIONS: readonly BondSection[] = [
  { slug: "government", kind: "government", label: "Government", title: "Government of India bonds", one: "government bond", about: "Loans to the central government, for up to 50 years. Interest is paid twice a year." },
  { slug: "treasury-bills", kind: "treasury_bill", label: "Treasury bills", title: "Treasury bills", one: "treasury bill", about: "Loans to the central government for a year or less. Sold below ₹100 and repaid at ₹100, with no interest in between." },
  { slug: "state", kind: "state", label: "State", title: "State government bonds", one: "state bond", about: "Loans to a state or union territory, also called state development loans. Interest is paid twice a year." },
  { slug: "company", kind: "company", label: "Company", title: "Company bonds", one: "company bond", about: "Loans to companies, public sector ones included. Repayment depends on the company, so its credit rating matters." },
];
export const GOLD_PATH = "/bonds/gold";
export const bondPath = (section: Pick<BondSection, "slug">): string => `/bonds/${section.slug}`;
