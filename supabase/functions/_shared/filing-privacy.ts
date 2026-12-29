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

/** What only an organisation's name carries: a legal form in any language, a trade, or a place. */
const LEGAL_FORM = /(?:^|[\s.,(-])(?:l\.?l\.?[cp]|l\.?p|p\.?l\.?c|inc\w*|limi?i?t\w*|\w*limited|\w*ltd|corp\w*|pte|pty|sdn|bhd|berhad|gmbh|mbh|kft|zrt|ltda?|lda|sau|sasu?|sac|saoc?|sae|spc|w\.?l\.?l|slu|suarl?|sarl|bvba|b ?\.?v|n\.?v|aps|a\/?s|ab|aktiebolag|oy|kg|ug|se|asa|eood|dooel|o[uü]|sia|ulc|dac|jsc|ooo|ao|sci|sprl|ewiv|kk|gk|k\.k|g ?k|fz\w*|\w*fzco|a\.?[sş]|s\.? ?[al]|s\.?l\.?u|s\.? ?r\.? ?l|s\.? ?r\.? ?o|s\.?à|sp|d\.?o|c\.? ?v|p\.?c|p\.? ?t|b\.?c|aop|jv|spv|ag|a\.b|s\.?p\.?a|s\.?a\.?r\.?l|s à r l|spolka|shpk|sty|sociedad|sociedade|societe|kabushiki|godo|anonim|sirket\w*|spółka|unlimited)(?=$|[\s.,)*#-])/i;
const TRADE_OR_PLACE = /\b(?:bank|fund|capital|securit\w+|authority|department|ministry|railways?|nigam|council|office|division|mutual|global|research|markets?|insurance|infra\w*|power|energ\w+|solar|wind|renewables?|urja|projects?|properties|property|propert\w*|technolog\w*|tech|techno\w*|pharma\w*|logistics|realty|developers|developments|builders|buildwell|construct\w*|concrete|consortium|venture|media|engineering|electronics?|plast\w+|polymers?|resorts?|hotels?|restaurants?|medical|health|healthcare|management|consulting|labs?|products?|agency|mills?|tyres?|cables?|networks?|digital|robotics|software|retail|works|workspace|marketing|financ\w*|housing|min(?:es|ing|erals?)|metals?|materials|roads?|express\w+|highways?|tollways?|airports?|ports?|parks?|shipping|gas|oil|petro\w*|water|packag\w+|packs|packers|papers|auto\w*|aerospace|organi[sz]ation|partnership|operations|instruments|surfactants|coatings|spinning|recyclers|cylinders|lifestyle|foods?|fashion|multiplex|vision|channel|group|club|america|americas|usa|uk|uae|india|hindustan|bharat|singapore|germany|france|spain|poland|turkey|mexico|canada|japan|china|thailand|malaysia|nordics?|europe|europa|iberia|africa|australia|egypt|qatar|bahrain|oman|iraq|brazil|brasil|tunisie|alg[eé]rie|italy|switzerland|austria|chile|venezuela|vietnam|dakar)\b/i;
const HONORIFIC = /^(?:m(?:r|rs|s|iss)|smt|sh(?:ri|\.)|sri|late|kumari|master)\b/i;

/**
 * Some filers list directors and their families as "subsidiary" (31 companies, December 2026). A name
 * with nothing in it that only an organisation's would have is taken for a person's: a real company is
 * lost from a list now and then, which is better than a private person in it. "Others" and "0" go too.
 */
export function couldBePerson(name: string): boolean {
  const text = name.normalize("NFC").trim();
  if (/^m\/s\b/i.test(text)) return false;
  if (!/\p{L}{2}/u.test(text) || /^(?:others?|total|none|nil|na)$/i.test(text)) return true;
  if (ORGANISATION_NAME.test(text) || LEGAL_FORM.test(text)) return false;
  if (HONORIFIC.test(text)) return true;
  return text.split(/\s+/).length > 1 && !/\d/.test(text) && !TRADE_OR_PLACE.test(text);
}

/** The party and relationship as they may be shown. */
export function withoutRelatives(party: string, relationship: string | null): { party: string; relationship: string | null } {
  if (PARTY_IS_A_RELATIVE.test(party) && !ORGANISATION_NAME.test(party)) return { party: RELATIVE, relationship: null };
  const family = FAMILY.exec(relationship ?? "");
  if (!relationship || !family) return { party, relationship };
  const isOrganisation = (ORGANISATION_NAME.test(party) && !PERSON_AS_TRUSTEE.test(party)) || ORGANISATION_SUBJECT.test(relationship.slice(0, family.index + family[0].length));
  if (!isOrganisation) return { party: RELATIVE, relationship: null };
  return { party, relationship: NAMES_A_RELATIVE.test(relationship) ? FAMILY_LINK : relationship };
}
