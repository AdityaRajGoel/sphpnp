/**
 * Relatives of directors are private people. A related-party filing names them; this site does
 * not: the deal is shown, the person is not. Until 26 Dec 2026 a relative was missed whenever the
 * wording mentioned a company ("Daughter of the Managing Director of the Company"), and grandchildren
 * "close family members" and filers' spellings ("Reletive", "Spouce") were missed altogether.
 */
export const RELATIVE = "A relative of a director or executive";
const FAMILY_LINK = "Linked through a director's family";

/** Not "parent" ("key management personnel of entity or parent" is a company), nor "sister concern". */
const FAMILY = /\b(?:rel[ae]tives?(?:of)?|(?:grand)?sons?|(?:grand)?daug(?:hter|ther)s?|close members?|grand(?:child|children|father|mother|parents?)|child|children|(?:close |immediate )*family members?|members? of (?:the |his |her |their )?(?:close |immediate )?family|uncle|aunt|cousins?|wife|husband|spou[sc]e|brothers?|sisters?(?! (?:concern|compan|subsidiar|entit|firm))|father|mother|niece|nephew|in-law)\b/i;
/** "Firm in which", "Entities controlled by", "Company of": what follows describes an organisation's owners. */
const ORGANISATION_SUBJECT = /\b(?:compan(?:y(?! secretary)|ies)|entit(?:y|ies)|firms?|enterprises?|partnership|proprietorship|concerns?|trusts?|societ(?:y|ies)|organi[sz]ations?|h\.?u\.?f\.?)\b[^;:]*\b(?:in which|where|over which|which|owned|own|controlled?|under|having|whose|with|by|of|interest\w*|influence\w*)\b/i;
const ORGANISATION_NAME = /\b(?:gratuity|scheme|s\.?r\.?l|limited|ltd|llp|pvt|private|inc|llc|fze|fzco|dmcc|gmbh|plc|corp|corporation|company|co|firm|trust|foundation|society|association|club|centre|center|kendra|school|college|university|institute|academy|hospitals?|clinic|institutions?|infrastructures?|farms?|exims?|laborator(?:y|ies)|industr(?:y|ies)|enterprises?|ventures?|holdings?|investments?|investors?|estates?|exports?|imports?|international|overseas|trad(?:ers|ing)|agenc(?:y|ies)|services|solutions|systems|technologies|chemicals?|textiles?|motors|brands|foods?|alloys|associates|partners|consultan(?:cy|ts))\b/i;
const NAMES_A_RELATIVE = /\b(?:shri|smt|mr|mrs|ms|dr|late)\b|\b(?:son|daughter|wife|husband|spouse|brother|sister|father|mother|niece|nephew)s?(?:'s)?\s+(?:wife\s+|husband\s+)?of\b/i;

/** Some companies write the family link into the name itself: "Mrs. X wife of Mr. Y", filed as "Other related party". */
const PARTY_IS_A_RELATIVE = /\b(?:relative|(?:grand)?son|(?:grand)?daughter|wife|husband|spouse|brother|sister|father|mother|niece|nephew)\s+of\b/i;

/** "Mr. X (as family trustee of the Y Trust)": a person, though a trust is named too. */
const PERSON_AS_TRUSTEE = /^(?:mr|mrs|ms|smt|shri)\b.*\btrustee\b/i;

/** The party and relationship as they may be shown. */
export function withoutRelatives(party: string, relationship: string | null): { party: string; relationship: string | null } {
  if (PARTY_IS_A_RELATIVE.test(party) && !ORGANISATION_NAME.test(party)) return { party: RELATIVE, relationship: null };
  const family = FAMILY.exec(relationship ?? "");
  if (!relationship || !family) return { party, relationship };
  const isOrganisation = (ORGANISATION_NAME.test(party) && !PERSON_AS_TRUSTEE.test(party)) || ORGANISATION_SUBJECT.test(relationship.slice(0, family.index + family[0].length));
  if (!isOrganisation) return { party: RELATIVE, relationship: null };
  return { party, relationship: NAMES_A_RELATIVE.test(relationship) ? FAMILY_LINK : relationship };
}
