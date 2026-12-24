/**
 * One width, padding and vertical rhythm for the company pages (stock, smaller stock, IPO,
 * unlisted). Each had its own, so gaps changed from page to page and between companies.
 * Sections carry no outer margin of their own: the stack spaces whatever renders, and a
 * section with nothing to show leaves no gap behind.
 */
export const COMPANY_MAIN = "container mx-auto max-w-7xl px-4 pb-16 pt-8 max-sm:pt-4";
export const COMPANY_STACK = "space-y-8 max-md:space-y-6";
/** Stock pages fold their sections into single rows on phones, which sit closer together. */
export const FOLDED_STACK = "space-y-8 max-md:space-y-4";
