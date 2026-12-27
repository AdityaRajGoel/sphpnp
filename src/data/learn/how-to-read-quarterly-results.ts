import type { LearnArticle } from "@/data/learnContent";

export const howToReadQuarterlyResults: LearnArticle = {
  slug: "how-to-read-quarterly-results",
  title: "How to Read a Company's Quarterly Results, Step by Step",
  metaDescription:
    "How to read quarterly results in India: due dates, consolidated or standalone, which lines matter, and how to spot profit that is not from the business.",
  category: "analysis",
  difficulty: "Beginner",
  readTime: 8,
  updated: "2026-12-27",
  answer:
    "Start with the consolidated figures and compare each line with the same quarter a year earlier. Read from the top: sales, operating profit and its margin, other income, one-off items, then net profit. If net profit grew much faster than operating profit, find out why before you trust it. Then read the notes and the auditor's report, where companies explain what changed.",
  keyTakeaways: [
    "Results are due within 45 days of the quarter's end, and within 60 days for the full year.",
    "Compare with the same quarter last year. The quarter just before can mislead when a business is seasonal.",
    "Operating profit shows how the business did. Net profit also carries other income, one-off items and tax.",
    "The balance sheet and cash flow come only twice a year, with the September and March results.",
  ],
  sources: [
    { label: "NSE: FAQs on financial results under Regulation 33 of SEBI's listing rules (November 2025)", url: "https://nsearchives.nseindia.com/web/mediaattachment/2025-11/FAQs_on_submission_of_financial_results_as_per_Regulation_33_of_SEBI_LODR_Regulations_2015_20251117171024.pdf" },
    { label: "SEBI (Listing Obligations and Disclosure Requirements) Regulations, Regulation 33", url: "https://ca2013.com/lodr-regulation-33/" },
  ],
  related: ["figures-before-quarterly-results", "pe-ratio", "asm-and-gsm-stages"],
  content: `## When results come out

A listed company must file its results with the exchange within **45 days** of the end of a quarter. The March quarter comes with the full year's audited accounts, and those have **60 days**.

| Quarter | Due by |
|---|---|
| April to June | 14 August |
| July to September | 14 November |
| October to December | 14 February |
| January to March, and the full year | 30 May |

The company names the board meeting date in advance. Our [results calendar](/results-calendar) lists the dates.

## Step 1: pick the right set of figures

Most groups publish two sets:

- **Consolidated** covers the parent company and its subsidiaries together.
- **Standalone** covers the parent alone.

When you own the share you own a part of the whole group, so consolidated is usually the one to read. Never compare a consolidated figure with a standalone one. The two can be far apart.

## Step 2: compare with the same quarter last year

Air conditioners sell in summer and jewellery sells before Diwali. Setting July to September beside April to June tells you about the season, not the company. Compare with the same quarter a year earlier, then look at the last four to eight quarters to see whether this one fits a pattern.

Festivals can move between quarters or months, so even a yearly comparison sometimes needs care.

## Step 3: read down the page

| Line | What it tells you |
|---|---|
| **Revenue from operations** | What the business sold |
| **Expenses** | Raw materials, staff and other running costs |
| **Operating profit** | What is left before other income, interest, depreciation and tax. Companies often call it EBITDA. You may have to work it out. |
| **Operating margin** | Operating profit as a share of revenue |
| **Other income** | Interest, dividends and gains on investments, not from the main business |
| **Finance costs and depreciation** | The cost of loans, and of equipment wearing out |
| **Exceptional items** | One-off gains or losses, such as selling land |
| **Net profit** | What is left for shareholders after tax |
| **EPS** | Net profit for each share |

## A worked example

This company is made up. All figures are in ₹ crore.

| | This year | Last year | Change |
|---|---|---|---|
| Revenue | 1,200 | 1,000 | +20% |
| Operating profit | 180 | 170 | +6% |
| Operating margin | 15% | 17% | |
| Other income | 60 | 10 | |
| Finance costs | 20 | 20 | |
| Depreciation | 40 | 40 | |
| Profit before tax | 180 | 120 | +50% |
| Tax | 45 | 30 | |
| **Net profit** | **135** | **90** | **+50%** |

The headline would say "profit up 50%". The table says something else. The business itself earned only 6% more on 20% more sales, and its margin fell. Most of the rise came from other income going from 10 to 60. The next question is whether that will happen again.

## Step 4: look for what will not repeat

- **Exceptional items** have their own line, before tax. Take them out before you compare.
- **Tax** can jump or drop for one quarter because of an old dispute or a change of tax regime. If profit before tax and net profit moved very differently, look here.
- **A small base.** Profit going from ₹2 crore to ₹6 crore is a 200% rise and still a small number.
- **A changed business.** After a merger or demerger, last year's figures may describe a different company. The notes say whether they were restated.

## Step 5: read the notes and the auditor's report

The notes sit below the table in small print. They explain one-off items, legal cases and changes in accounting. Quarterly results that are not audited come with the auditor's **limited review**, a lighter check than a full audit. Look for the words "qualified" or "emphasis of matter". They mean the auditor wants you to notice something.

## Step 6: twice a year, check cash and debt

The balance sheet and the cash flow statement come with the September and March results only. Use them to check two things:

- **Is profit turning into cash?** If profit grows while cash from operations does not, customers may be paying late or stock may be piling up.
- **Is debt rising?** Growth paid for with loans carries interest whether or not sales continue.

## Banks and insurers are different

A bank has no "sales" in the usual sense. Look at net interest income (interest earned less interest paid), the net interest margin, bad loans as a share of all loans, and the money set aside for them. For an insurer, look at premium, claims and, for life insurers, the value of new business.

## Six questions to finish with

1. Did sales grow compared with the same quarter last year?
2. Did operating profit grow as fast as sales?
3. How much of the net profit came from other income or a one-off?
4. Is this quarter in line with the last few?
5. What do the notes and the auditor point out?
6. Is cash coming in, and is debt under control?

Every [stock page](/screener) on this site shows past quarters side by side, along with the company's own announcements.`,
};
