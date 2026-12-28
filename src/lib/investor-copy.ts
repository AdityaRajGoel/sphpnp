import type { Faq } from "@/lib/market-page-copy";
import { WORLD_HREF } from "@/lib/market-pages";

/** What the pages about big investors say about the form their figures come from. */
export const FORM_SOURCE = "Figures from form 13F, which large investors file with the US Securities and Exchange Commission within 45 days of each quarter's end.";
export const FORM_FAQ: Faq[] = [
  { q: "Is this everything they own?", a: "No. The form covers shares traded in the United States. It leaves out cash, most bonds, shares listed only elsewhere, private companies and bets on a fall." },
  { q: "How old are the figures?", a: "They show the last day of a quarter and can be filed up to 45 days later. The investor may have bought or sold since." },
  { q: "Should I copy them?", a: "This page is a record, not advice. A large investor's reasons, size, tax and time are not yours, and a holding on the form may be one half of a trade whose other half is not shown." },
  { q: "Why is a holding's name shortened?", a: "The form cuts long names. Where the name matches a company we follow, it leads to that company's page." },
];
export const investorHref = (slug: string): string => `${WORLD_HREF}/investors/${slug}`;
