import type { LearnArticle } from "@/data/learnContent";

export const figuresBeforeQuarterlyResults: LearnArticle = {
  slug: "figures-before-quarterly-results",
  title: "What You Can Know Before a Company's Quarterly Results",
  metaDescription:
    "Vehicle registrations, insurance premium, card spending and fund assets are published before companies report. Where to find them, and what they leave out.",
  category: "analysis",
  difficulty: "Intermediate",
  readTime: 7,
  updated: "2026-12-27",
  answer:
    "For some industries, a good part of the quarter is public weeks before the results. Dealers publish vehicle registrations by maker, insurance councils publish premium by insurer, the Reserve Bank publishes card spending by bank, and AMFI publishes each fund house's assets. Many companies also file their own monthly or quarterly updates. These figures show how much business was done. They do not show profit.",
  keyTakeaways: [
    "Official figures are out early for vehicle makers, insurers, card issuers and fund houses.",
    "Compare the same months a year earlier, and add the months together when a festival has moved.",
    "Volume is not profit: prices, costs, claims, bad loans and tax are known only from the results.",
    "Published figures are fair to use. Trading on results leaked before they are announced is against the law.",
  ],
  sources: [
    { label: "Federation of Automobile Dealers Associations: monthly vehicle retail data", url: "https://www.fada.in/press-release-list.php" },
    { label: "Life Insurance Council: new business performance", url: "https://www.lifeinscouncil.org/industry%20information/NewBusinessPerformance" },
    { label: "General Insurance Council: segment-wise report", url: "https://www.gicouncil.in/statistics/industry-statistics/segment-wise-report/" },
    { label: "Reserve Bank of India: bank-wise card statistics", url: "https://www.rbi.org.in/Scripts/ATMView.aspx" },
    { label: "AMFI: average assets by fund house", url: "https://www.amfiindia.com/aum-data/average-aum" },
    { label: "SEBI: FAQs on the insider trading regulations (November 2026)", url: "https://www.sebi.gov.in/sebi_data/faqfiles/nov-2026/1793966834929.pdf" },
  ],
  related: ["how-to-read-quarterly-results", "pe-ratio", "asm-and-gsm-stages"],
  content: `## Why anything is known early

A company has 45 days after a quarter ends to publish its results. Regulators and industry bodies work to their own timetable, and several of them name each company in their monthly figures. By the time the results arrive, some of the story has been public for weeks.

## Who publishes what

| Industry | Figure | Published by | When |
|---|---|---|---|
| Cars, two-wheelers, trucks, tractors | Vehicles registered, by maker | FADA, the dealers' federation | First week of the next month |
| Life insurance | New business premium and policies | Life Insurance Council | Second week of the next month |
| General and health insurance | Gross premium | General Insurance Council | The following month |
| Credit cards | Cards in use and money spent, by bank | Reserve Bank of India | About two months later |
| Mutual fund houses | Average assets managed | AMFI | First days of the next quarter |

We collect these on one page, [Before the results](/before-results), with a year earlier beside each figure and the results date where one is known.

## Updates from the companies themselves

Many companies do not wait for the results. Vehicle makers file their sales at the start of each month. Several banks file loans and deposits within days of the quarter's end, and some miners and metal companies file output. These are announcements to the stock exchange, so everyone gets them at the same time. They are often marked provisional.

## What each figure leaves out

**Vehicles registered** are what buyers took home. A maker's own sales are what it sent to dealers, and usually include exports. When dealers are building up stock, the company's number runs ahead of registrations. Later it has to fall back.

**New business premium** counts only policies sold in the period. A life insurer also collects renewal premium on every older policy, and that is often the larger part.

**Gross premium** is counted on the day a policy is sold. In the accounts it is spread over the policy's life, and claims decide whether it made money.

**Card spending** earns the issuer a fee. The larger risks, unpaid balances and bad loans, are not in the figure.

**Average assets** are the base on which a fund house charges its fee. The fee is lower on debt funds than on equity funds, so the mix matters as much as the total.

## A real example of how a month can mislead

Here are Hero MotoCorp's registrations around Diwali, from FADA's monthly releases:

| | 2026 | 2025 | Change |
|---|---|---|---|
| October | 5,98,433 | 10,06,796 | −40.6% |
| November | 11,94,438 | 8,99,822 | +32.7% |
| **Both months** | **17,92,871** | **19,06,618** | **−6.0%** |

October looks like a collapse and November looks like a boom. Neither is true. Diwali fell on 20 October in 2025 and on 8 November in 2026, so festival buying moved from one month to the other. Only the two months together can be compared fairly.

## How to use these figures

1. **Compare the same months.** If October and November are out, set them beside October and November of last year.
2. **Watch the share as well as the growth.** A maker can grow 10% and still lose ground if the industry grew 20%.
3. **Check how much of the company the figure covers.** Two-wheelers are nearly all of Hero MotoCorp. Credit cards are one business among many at HDFC Bank.
4. **Look back.** See how the same figure moved in earlier quarters and what the company went on to report. The link is close for some companies and loose for others.
5. **Then read the results.** Margins, costs and one-off items decide profit. See [how to read quarterly results](/learn/how-to-read-quarterly-results).

A good figure may also be in the price already. Everyone else can see it too.

## Where the line is

Everything above was published for anyone to read. The results themselves are different. Until a company announces them they are unpublished price-sensitive information, and trading on them is insider trading. That is why a company's own insiders are barred from trading in its shares from the end of each quarter until 48 hours after the results are out.

If someone offers you a company's numbers "before they are declared", do not act on them and do not pass them on.`,
};
