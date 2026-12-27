/** The currencies the converter offers. Every rate answered from the VPS on 27 Dec 2026, as units per US dollar. */
export type Currency = { code: string; name: string };

export const CURRENCIES: Currency[] = ([
  ["INR", "Indian rupee"], ["USD", "US dollar"], ["EUR", "Euro"], ["GBP", "British pound"], ["AED", "UAE dirham"],
  ["SAR", "Saudi riyal"], ["QAR", "Qatari riyal"], ["KWD", "Kuwaiti dinar"], ["BHD", "Bahraini dinar"], ["OMR", "Omani rial"],
  ["SGD", "Singapore dollar"], ["JPY", "Japanese yen"], ["KRW", "South Korean won"], ["CNY", "Chinese yuan"], ["HKD", "Hong Kong dollar"],
  ["TWD", "Taiwan dollar"], ["AUD", "Australian dollar"], ["NZD", "New Zealand dollar"], ["CAD", "Canadian dollar"], ["CHF", "Swiss franc"],
  ["SEK", "Swedish krona"], ["NOK", "Norwegian krone"], ["DKK", "Danish krone"], ["PLN", "Polish zloty"], ["CZK", "Czech koruna"],
  ["TRY", "Turkish lira"], ["ILS", "Israeli shekel"], ["ZAR", "South African rand"], ["BRL", "Brazilian real"], ["MXN", "Mexican peso"],
  ["IDR", "Indonesian rupiah"], ["MYR", "Malaysian ringgit"], ["THB", "Thai baht"], ["PHP", "Philippine peso"], ["VND", "Vietnamese dong"],
  ["NPR", "Nepalese rupee"], ["LKR", "Sri Lankan rupee"], ["BDT", "Bangladeshi taka"], ["MUR", "Mauritian rupee"], ["MVR", "Maldivian rufiyaa"],
] as [string, string][]).map(([code, name]) => ({ code, name }));

export type LiveRate = {
  /** Units of the currency for one US dollar. */
  per_usd: number;
  /** The close before it, for the day's change; null when the source sends none. */
  previous: number | null;
  /** When the rate was quoted; null for the dollar itself. */
  at: string | null;
};
export type LiveRates = { generated_at: string; rates: Record<string, LiveRate> };
