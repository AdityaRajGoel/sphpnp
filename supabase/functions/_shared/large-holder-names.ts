// Who filed a Regulation 29 disclosure: an organisation we may name, or a private
// person (or family trust) we may not. When the words do not settle it, a person.
// Pure.

export type HolderKind = "company" | "fund" | "trust" | "bank" | "government" | "person" | "family_trust";

const ORG = /\b(limited|limted|llimited|ltd|pvt|llp|llc|plc|inc|corp|corporation|company|lp|funds?|trust|bank|capital|holdings?|ventures?|investments?|gmbh|pte|pcc|vcc|sicav|dmcc|authority|foundation|insurance|assurance|aktiebolaget|aktiengesellschaft|asset management|financial group)\b/i;
// Short legal forms are also people's initials, so they count only at the end of a name.
const ORG_END = /(\b(AG|AB|SA)|\bS\.A\.?|\bB\.V\.?|\bN\.V\.?|\bN\.A\.?)$/;
const COMPANY_END = /\b(limited|ltd|llp|llc|plc)\b\W*$/i;
const GOVERNMENT = /^\W*(the\s+)?((president|governor)\s+of\s|government\s+of\s)/i;
/** A family, not an institution. */
const ALWAYS_PERSON = /\b(huf|h\.u\.f|hindu undivided|karta|proprietor|partner of|director of)\b|\b[swd]\/o\b/i;
const TITLE = /\b(mr|mrs|ms|shri|smt|sri|dr|kumari|late)\b/i;
const INSTITUTIONAL_TRUST = /\b(limited|ltd|bank|funds?|mutual|employees?|esop|esos|welfare|charitable|foundation|pension|provident|benefit|unit trust|investment trust|trusteeship|company)\b/i;
/** Words that make "A and B" one company's name rather than two holders. */
const BUSINESS = /^(investments?|lnvestment|nvestments|trading|traders|finance|securities|capital|consultants?|consulting|infrastructure|infra|properties|property|power|mines|coal|fittings|processors|industries|exports|resorts|retreate?|port|sponge|pipes|even|stock|share|equity|realty|logistics|engineering|estate|steel|chemicals|textiles|construction|direct|indirect|subsidiaries|shanghai|co)$/i;
const ENDS_AS_COMPANY = /\b(limited|ltd|llp|llc|plc)\W*$/i;
const PAC_TAIL = /[\s,(]+(along\s*with|long with|alongwith|with|and|&)\s+(the\s+)?(its\s+)?(pacs?|persons?\s+acting\s+in\s+concert|others)\W*$/i;
/** Who a holder acts for; what follows can name people and is not kept. */
const CAPACITY = /\s*[,(]?\s*\b(acting|on behalf|for and on behalf|as the |as a |as security|as trustee|as debenture|through its|in our capacity|pledgee)\b.*$/i;
const HARMLESS_BRACKET = /\b(formerly|previously|mauritius|singapore|india|delhi|a\s*&\s*s)\b/i;
const PLACE = /^(mauritius|germany|singapore|india|japan|netherlands|sweden|[a-z ]+ branch)$/i;

/** The name without brackets that could hold a person's name, and without whom it acts for. */
export function cleanName(raw: string): string {
  const kept: string[] = [];
  let text = raw;
  // Innermost brackets first, so "(through its trustee, X (Y) Limited" goes whole.
  for (let before = ""; before !== text;) {
    before = text;
    text = text.replace(/\(([^()]*)\)/g, (all, inside: string) => (HARMLESS_BRACKET.test(inside) ? `⟦${kept.push(all) - 1}⟧` : " "));
  }
  return text
    .replace(/\([^)]*$/, "")
    .replace(/⟦(\d+)⟧/g, (_, i: string) => kept[Number(i)])
    .replace(CAPACITY, "")
    .replace(/,?\s*\b(a category\b|registered with\b).*$/i, "")
    .replace(/\s+/g, " ")
    .replace(/[\s,;]+$/, "")
    .trim();
}

const words = (s: string) => s.trim().split(/\s+/).map((w) => w.replace(/[^a-z]/gi, ""));

/** Splits "A, B and C" into holders, leaving "Coal and Mines" or "Larsen & Toubro" whole. */
function holders(name: string): string[] {
  const joined = name
    .replace(/\([^()]*\)/g, " ")
    .replace(/\bm\/s\.?/gi, " ")
    .replace(/\ba\/c\b/gi, "account")
    .replace(/,\s*(?=(inc|ltd|limited|llc|llp|lp|n\.a)\b)/gi, " ");
  return joined.split(/[,;/]|\s+with\s+/i).flatMap((part) => {
    const out: string[] = [];
    let rest = part;
    let seen = "";
    for (let m = /\s+and\s+|\s*&\s*/i.exec(rest); m; m = /\s+and\s+|\s*&\s*/i.exec(rest)) {
      const left = seen + rest.slice(0, m.index);
      const right = rest.slice(m.index + m[0].length);
      const before = words(left).at(-1) ?? "";
      const [first = "", second = ""] = words(right);
      const after = first.toLowerCase() === "its" ? second : first;
      // "XYZ Investments and Ramesh Patel" is two holders: the right side must read like a company too.
      const goesOn = BUSINESS.test(before) && words(right).some((w) => BUSINESS.test(w) || ORG.test(w));
      const oneWord = m[0].includes("&") && words(left).length === 1;
      if (!ENDS_AS_COMPANY.test(left) && (goesOn || BUSINESS.test(after) || oneWord)) seen = left + m[0];
      else { out.push(left); seen = ""; }
      rest = right;
    }
    return [...out, seen + rest];
  }).map((p) => p.trim()).filter((p) => p.replace(/[^a-z]/gi, "") && !PLACE.test(p));
}

function one(part: string): HolderKind {
  if (TITLE.test(part) && !COMPANY_END.test(part)) return "person";
  if (/\bfamily\b/i.test(part) && !COMPANY_END.test(part)) return /trust|foundation/i.test(part) ? "family_trust" : "person";
  if (!ORG.test(part) && !ORG_END.test(part.replace(/[\s,]+$/, ""))) return "person";
  if (/\btrustee\b/i.test(part) && !/\b(limited|ltd|llp|funds?)\b/i.test(part)) return "person";
  if (/\btrust\b/i.test(part) && !INSTITUTIONAL_TRUST.test(part)) return "family_trust";
  if (/\bbank\b/i.test(part)) return "bank";
  if (/\bfunds?\b/i.test(part)) return "fund";
  if (/\btrust\b/i.test(part)) return "trust";
  return "company";
}

/** The kind of holder, and the name to store: null whenever it would point at private people. */
export function classifyHolder(raw: string): { kind: HolderKind; name: string | null } {
  const text = raw.replace(/\s+/g, " ").trim();
  if (ALWAYS_PERSON.test(text)) return { kind: "person", name: null };
  if (GOVERNMENT.test(text)) return { kind: "government", name: cleanName(text.replace(/\bacting through\b.*$/i, "")) || null };
  const name = cleanName(text.replace(PAC_TAIL, ""));
  const kinds = holders(name).map(one);
  if (kinds.length === 0 || kinds.includes("person")) return { kind: "person", name: null };
  if (kinds.includes("family_trust")) return { kind: "family_trust", name: null };
  return { kind: kinds[0], name: PAC_TAIL.test(text) ? `${name} along with PACs` : name };
}
