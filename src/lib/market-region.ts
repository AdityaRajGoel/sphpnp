/**
 * Which market a reader probably wants, from the time zone their device is set
 * to. Read on the device and never sent anywhere: no IP lookup and no location
 * prompt. It is a guess, so the page only ever suggests; it never redirects.
 */

/** India's market page is /market-pulse, not a page in the catalog. */
export const INDIA_SLUG = "india";

const US = /^(America\/(New_York|Detroit|Chicago|Denver|Boise|Phoenix|Los_Angeles|Anchorage|Juneau|Sitka|Metlakatla|Yakutat|Nome|Adak|Menominee|Indianapolis|Louisville|Fort_Wayne|Shiprock|Indiana\/.+|Kentucky\/.+|North_Dakota\/.+)|Pacific\/Honolulu|US\/.+)$/;
const CANADA = /^(America\/(Toronto|Montreal|Vancouver|Edmonton|Winnipeg|Halifax|St_Johns|Regina|Moncton|Glace_Bay|Goose_Bay|Whitehorse|Yellowknife|Iqaluit|Inuvik|Rankin_Inlet|Resolute|Cambridge_Bay|Dawson|Dawson_Creek|Fort_Nelson|Creston|Swift_Current|Thunder_Bay|Nipigon|Rainy_River|Atikokan)|Canada\/.+)$/;
/** European countries without a page of their own see the Europe page. */
const EUROPE = /^(Europe\/(Athens|Bratislava|Brussels|Bucharest|Budapest|Dublin|Helsinki|Lisbon|Ljubljana|Luxembourg|Malta|Mariehamn|Prague|Riga|Sofia|Tallinn|Vienna|Vilnius|Warsaw|Zagreb)|Asia\/Nicosia|Atlantic\/(Madeira|Azores)|Eire|Portugal|Poland)$/;

const RULES: [RegExp, string][] = [
  [/^Asia\/(Kolkata|Calcutta)$/, "india"],
  [US, "us"],
  [CANADA, "canada"],
  [/^(Europe\/(London|Belfast|Jersey|Guernsey|Isle_of_Man)|GB)$/, "uk"],
  [/^Europe\/(Berlin|Busingen)$/, "germany"],
  [/^Europe\/(Paris|Monaco)$/, "france"],
  [/^Europe\/(Rome|San_Marino|Vatican)$/, "italy"],
  [/^(Europe\/(Madrid|Andorra)|Africa\/Ceuta|Atlantic\/Canary)$/, "spain"],
  [/^Europe\/(Zurich|Vaduz)$/, "switzerland"],
  [/^Europe\/Amsterdam$/, "netherlands"],
  [/^Europe\/Stockholm$/, "sweden"],
  [/^Europe\/Copenhagen$/, "denmark"],
  [/^Europe\/Oslo$/, "norway"],
  [/^((Europe|Asia)\/Istanbul|Turkey)$/, "turkey"],
  [EUROPE, "europe"],
  [/^Asia\/Dubai$/, "uae"],
  [/^Asia\/Riyadh$/, "saudi-arabia"],
  [/^(Asia\/)?Singapore$/, "singapore"],
  [/^(Asia\/Hong_Kong|Hongkong)$/, "hong-kong"],
  [/^(Asia\/(Shanghai|Urumqi|Chongqing|Harbin|Kashgar)|PRC)$/, "china"],
  [/^(Asia\/Tokyo|Japan)$/, "japan"],
  [/^(Asia\/Seoul|ROK)$/, "south-korea"],
  [/^(Asia\/Taipei|ROC)$/, "taiwan"],
  [/^Australia\/.+$/, "australia"],
  [/^(Pacific\/(Auckland|Chatham)|NZ(-CHAT)?)$/, "new-zealand"],
  [/^Asia\/(Jakarta|Pontianak|Makassar|Ujung_Pandang|Jayapura)$/, "indonesia"],
  [/^Asia\/(Kuala_Lumpur|Kuching)$/, "malaysia"],
  [/^Asia\/Bangkok$/, "thailand"],
  [/^(Asia\/(Jerusalem|Tel_Aviv)|Israel)$/, "israel"],
  [/^Africa\/Johannesburg$/, "south-africa"],
  [/^(America\/(Sao_Paulo|Bahia|Fortaleza|Recife|Belem|Manaus|Cuiaba|Campo_Grande|Porto_Velho|Boa_Vista|Rio_Branco|Maceio|Araguaina|Santarem|Eirunepe|Noronha)|Brazil\/.+)$/, "brazil"],
  [/^(America\/(Mexico_City|Monterrey|Merida|Cancun|Chihuahua|Ciudad_Juarez|Hermosillo|Mazatlan|Tijuana|Matamoros|Ojinaga|Bahia_Banderas)|Mexico\/.+)$/, "mexico"],
];

/** The market slug for a time zone ("Asia/Dubai" is "uae"), or null where there is no page for it. */
export const marketSlugForZone = (timeZone: string | undefined): string | null =>
  (timeZone && RULES.find(([pattern]) => pattern.test(timeZone))?.[1]) || null;

export function deviceTimeZone(): string | undefined {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone;
  } catch {
    return undefined;
  }
}

/** The region whose suggestion the reader has already answered, so it is not asked again. */
const ANSWERED_KEY = "market-region-answered";

export function regionAnswered(): string | null {
  try {
    return window.localStorage.getItem(ANSWERED_KEY);
  } catch {
    return null;
  }
}

export function rememberRegionAnswer(region: string): void {
  try {
    window.localStorage.setItem(ANSWERED_KEY, region);
  } catch {
    // Storage blocked: the suggestion comes back on the next page, which is harmless.
  }
}
