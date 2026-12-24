/**
 * Deals with related parties (promoters, directors, group companies), from the half-yearly
 * standalone results filing.
 *
 * A deal between the company and its subsidiary is filed twice, once by each side, so the
 * totals here add up only the listed company's own rows.
 */
import { clip, factGroups, readFacts, rowsOf, toNumber } from "./xbrl-facts.ts";

export type RelatedPartyDeal = {
  party: string;
  relationship: string | null;
  type: string;
  /** Rupees over the half year. */
  amount: number;
  /** Rupees still owed at the end of it. */
  balance: number | null;
  /** The subsidiary that made the deal; null when it was the listed company itself. */
  entity: string | null;
};
export type RelatedParties = {
  transactions: RelatedPartyDeal[];
  /** All the filing's deals, of which `transactions` holds the largest. */
  count: number;
  by_type: { type: string; amount: number }[];
};

const MAX_DEALS = 40;
const FIELDS = {
  entity: "NameOfListedEntityOrSubsidiaryEnteringIntoTheTransaction",
  party: "NameOfCounterParty",
  relationship: "RelationshipOfTheCounterpartyWithTheListedEntityOrItsSubsidiary",
  type: "TypeOfRelatedPartyTransaction",
  detail: "DetailsOfOtherRelatedPartyTransaction",
  amount: "AmountOfRelatedPartyTransactionDuringTheReportingPeriod",
  balance: "AmountOfRelatedPartyTransaction",
} as const;
/** The size of the company, from the same filing's balance sheet and profit statement. */
const SIZE = new Set<string>(["Assets", "TotalAssets", "Income", "TotalIncome", "RevenueFromOperations", "InterestEarned"]);
const WANTED = new Set<string>([...Object.values(FIELDS), ...SIZE, "NameOfTheCompany"]);
/**
 * Rupees typed into a form that asks for lakhs come out 1,00,000 times too large (Apollo Micro
 * Systems, September 2026: a deal 1,800 times its assets). Loans rolled over within a group reach
 * about six times the assets, so past this multiple the filing's deals are not shown at all.
 */
const MAX_TIMES_COMPANY = 10;
/** For a filing without those figures: more than any Indian company's half-year sales. */
const MAX_DEAL = 5e12;

const FAMILY = /\b(relatives?|sons?|daughters?|wife|husband|spouse|brothers?|sisters?|father|mother|parents?|niece|nephew|in-law)\b/i;
const ORGANISATION = /\b(compan(y|ies)|entit(y|ies)|firms?|enterprises?|subsidiar(y|ies)|associates?|ventures?|trust|foundation|limited|ltd|llp|pvt|private|inc|holding|interested|controlled|influence)\b/i;
const RELATIVE = "A relative of a director or executive";

const companyWords = (name: string) => name.toLowerCase().replace(/\b(limited|ltd|the)\b|[^a-z0-9]/g, "");

/** Relatives of directors are private people: the deal is shown, the name is not. */
const isPrivatePerson = (party: string, relationship: string | null) =>
  FAMILY.test(relationship ?? "") && !ORGANISATION.test(relationship ?? "") && !ORGANISATION.test(party);

export function parseRelatedParties(xml: string): RelatedParties | null {
  const facts = readFacts(xml, (name) => WANTED.has(name));
  const company = companyWords(facts.find((f) => f.name === "NameOfTheCompany")?.value ?? "");
  const deals = new Map<string, RelatedPartyDeal>();
  for (const row of rowsOf(factGroups(facts), "RelatedPartyTransaction")) {
    const filedParty = row.get(FIELDS.party);
    const amount = toNumber(row.get(FIELDS.amount));
    if (!filedParty || !amount) continue;
    const filedType = row.get(FIELDS.type) ?? "Other";
    const detail = row.get(FIELDS.detail);
    const type = /other/i.test(filedType) && detail ? clip(detail, 90) : filedType;
    const filedRelationship = row.get(FIELDS.relationship) ?? null;
    const hidden = isPrivatePerson(filedParty, filedRelationship);
    const party = hidden ? RELATIVE : clip(filedParty, 120);
    const relationship = hidden || !filedRelationship ? null : clip(filedRelationship, 120);
    const filedEntity = row.get(FIELDS.entity);
    const entity = filedEntity && company && companyWords(filedEntity) !== company ? clip(filedEntity, 120) : null;
    const key = [entity, party, type].join("|").toLowerCase();
    const known = deals.get(key);
    const balance = toNumber(row.get(FIELDS.balance));
    deals.set(key, known
      ? { ...known, amount: known.amount + amount, balance: known.balance === null && balance === null ? null : (known.balance ?? 0) + (balance ?? 0) }
      : { party, relationship, type, amount, balance, entity });
  }
  if (deals.size === 0) return null;

  const all = [...deals.values()].sort((a, b) => Math.abs(b.amount) - Math.abs(a.amount));
  const size = Math.max(0, ...facts.filter((f) => SIZE.has(f.name) && /^(?:One|Four)[DI]$/.test(f.context)).map((f) => toNumber(f.value) ?? 0));
  if (Math.abs(all[0].amount) > (size > 0 ? size * MAX_TIMES_COMPANY : MAX_DEAL)) return null;
  const totals = new Map<string, number>();
  for (const d of all.filter((x) => x.entity === null)) totals.set(d.type, (totals.get(d.type) ?? 0) + d.amount);
  return {
    transactions: all.slice(0, MAX_DEALS),
    count: all.length,
    by_type: [...totals].map(([type, amount]) => ({ type, amount })).sort((a, b) => b.amount - a.amount).slice(0, 8),
  };
}
