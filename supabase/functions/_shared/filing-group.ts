/**
 * The company's group, as its related-party filing states it: who owns it, and which companies it
 * owns or shares in. Relationships are free text ("STEP DOWN SUBSIDIARY", "Subsidiary of the
 * holding company"), so only wordings that state the link to the company itself are taken; a
 * fellow subsidiary or a promoter's firm is the group's business, not this company's.
 */
import { couldBePerson } from "./filing-privacy.ts";

export type GroupRole = "parent" | "subsidiary" | "associate" | "joint_venture";
export type GroupMember = { name: string; role: GroupRole };
export type GroupDeal = { party: string; relationship: string | null; entity: string | null };

/** Filings of large groups name hundreds of subsidiaries. */
const MAX_MEMBERS = 150;
/** More "holding companies" than this means the filer wrote its own role in the column, not the party's. */
const MAX_PARENTS = 3;

const NOT_ITS_OWN = /fellow|former|joint venture(?:r| partner)|common control|significant influence|promoter|director|kmp|managerial|management personnel|relative|interested|\bof (?:the |its )?(?:ultimate |immediate )?(?:holding|parent|subsidiar|associate|joint venture)|of an associate|(?:holding|parent)(?: company)? ?s subsidiar/;
const STAFF_FUND = /\b(?:trust|gratuity|provident|pension|superannuation|foundation)\b/i;
const PARENT = /^(?:the )?(?:ultimate |immediate |intermediate |intermediary )?(?:holding|parent)(?: company| entity)?$/;

export function groupRole(relationship: string | null): GroupRole | null {
  const text = (relationship ?? "").toLowerCase().replace(/\bsubsid[a-z]*y\b/g, "subsidiary").replace(/\bsubsid[a-z]*ies\b/g, "subsidiaries").replace(/[^a-z ]+/g, " ").replace(/\s+/g, " ").trim();
  if (!text || NOT_ITS_OWN.test(text)) return null;
  if (PARENT.test(text)) return "parent";
  if (/joint venture|jointly controlled|joint operation/.test(text)) return "joint_venture";
  if (/subsidiar/.test(text) && !/holding|parent|associate/.test(text)) return "subsidiary";
  if (/^(?:an )?associates?(?: compan(?:y|ies)| entit(?:y|ies)| of (?:the )?company)?$/.test(text)) return "associate";
  return null;
}

/** One name per company, whatever its capitals, legal suffix and punctuation. */
export const memberKey = (name: string): string =>
  name.toLowerCase().replace(/\([^)]*\)/g, " ").replace(/\b(?:limited|ltd|private|pvt|the|m\/s)\b/g, " ").replace(/[^a-z0-9]+/g, "");

export function groupMembers(deals: readonly GroupDeal[]): GroupMember[] {
  const members = new Map<string, GroupMember>();
  const add = (name: string, role: GroupRole) => {
    const key = memberKey(name);
    if (key && !members.has(key) && !couldBePerson(name)) members.set(key, { name: name.trim(), role });
  };
  for (const deal of deals.filter((d) => d.entity === null)) {
    const role = groupRole(deal.relationship);
    if (role) add(deal.party, role);
  }
  // A subsidiary's own deals are filed in its name; so are its staff funds'.
  for (const deal of deals) if (deal.entity && !STAFF_FUND.test(deal.entity)) add(deal.entity, "subsidiary");
  const all = [...members.values()];
  const parents = all.filter((m) => m.role === "parent");
  return (parents.length > MAX_PARENTS ? all.filter((m) => m.role !== "parent") : all).slice(0, MAX_MEMBERS);
}
