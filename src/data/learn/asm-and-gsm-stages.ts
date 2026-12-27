import type { LearnArticle } from "@/data/learnContent";

export const asmAndGsmStages: LearnArticle = {
  slug: "asm-and-gsm-stages",
  title: "ASM and GSM in the Share Market: What Each Stage Means",
  metaDescription:
    "What ASM and GSM mean, why a share is put on the list, what changes at each stage (margin, price band, trade-for-trade) and how a share comes off it.",
  category: "trading",
  difficulty: "Intermediate",
  readTime: 7,
  updated: "2026-12-27",
  answer:
    "ASM and GSM are lists the stock exchanges keep of shares that need extra care. ASM is about trading: the price or volume has moved far more than usual. GSM is about the company: its price looks high for its size and finances. You can still buy and sell a listed share, but you pay the full amount upfront, and higher stages add a tighter price band, delivery-only trading or, in GSM, one trading day a week.",
  keyTakeaways: [
    "ASM (Additional Surveillance Measure) follows unusual price and volume. GSM (Graded Surveillance Measure) follows weak finances against a high price.",
    "Long-term ASM has four stages, short-term ASM has two, and GSM has four after a waiting list called stage 0.",
    "From the first stage of long-term ASM or GSM you need 100% margin, so there is no leverage.",
    "NSE says being on the ASM list is not an adverse action against the company.",
  ],
  sources: [
    { label: "NSE: FAQs on Additional Surveillance Measure, version 1.2 (August 2026)", url: "https://nsearchives.nseindia.com/web/mediaattachment/2026-08/FAQs_-_Additional_Surveillance_Measure_ASM_20260812103311.pdf" },
    { label: "NSE: FAQs on Graded Surveillance Measure, version 1.1 (June 2026)", url: "https://nsearchives.nseindia.com/web/mediaattachment/2026-06/FAQs_-_Graded_Surveillance_Measure_GSM_Version_1.1_20260612125858.pdf" },
    { label: "NSE: FAQs on Enhanced Surveillance Measure", url: "https://nsearchives.nseindia.com/web/sites/default/files/inline-files/FAQs%20-%20Enhanced%20Surveillance%20Measure%20%28ESM%29_Updated1.pdf" },
  ],
  related: ["margin-trading-facility-mtf", "fno-basics", "how-to-read-quarterly-results"],
  content: `## Why the exchanges keep these lists

SEBI and the exchanges check every listed share against a set of rules. A share that meets the rules goes on a list, and trading in it gets stricter. The aim is to slow down trading that may have run ahead of the facts, and to make buyers stop and think.

The lists are not a rating of the company. NSE's own words on ASM are that shortlisting is "purely on account of market surveillance".

## Long-term ASM: four stages

A share goes on the list when it meets any one of seven tests, and usually starts at stage I. Most of the tests combine a large price move with trading that is concentrated in a few hands. One example: the gap between the high and low over three months is above 150%, the top 25 clients account for at least 25% of the volume over the last 30 days, and the company is worth more than ₹100 crore. The price limits are raised when the Nifty itself has gone up.

| Stage | What changes |
|---|---|
| **I** | 100% margin |
| **II** | 100% margin, and the price band drops to the next lower level |
| **III** | 100% margin, and the price band drops one level again |
| **IV** | 100% margin, a 5% price band, and every trade settled by delivery |

The margin applies from the third trading day after the share is picked.

One test skips the early stages. A company worth more than ₹1,000 crore whose share has risen 200% or more in a year, already trades in a price band of 10% or less, and is bought and sold mostly by a few clients goes straight to stage IV.

A share moves up a stage if, over five trading days in a row, its price changes by 25% or more (again adjusted for the Nifty) while the top 25 clients account for at least 30% of the volume.

**Getting out takes time.** A share stays in the framework for at least 90 calendar days. After that it is reviewed every week and steps down one stage at a time.

## Short-term ASM: two stages

This list catches sharp moves over days instead of months, such as a 25% change in five trading days or 40% in fifteen, with the top 25 clients at 30% or more of the volume.

| Stage | Margin |
|---|---|
| **I** | 50%, or the existing margin if that is higher |
| **II** | 100% |

The share stays for at least 5 or 15 trading days, depending on which test it met, and is then reviewed.

## When the share has futures and options

Shares with futures and options can go on both ASM lists, and the margins then apply to their contracts too. In long-term ASM the limit on total open positions is cut to 75% at stage II and 50% at stage III. At stage IV the exchange stops issuing new contracts, and once the existing ones expire the share trades like any other cash-market share.

## GSM: weak finances against a high price

GSM looks at the company's accounts. For a main-board share there are two ways in:

- **Small balance sheet:** net worth of ₹10 crore or less and net fixed assets of ₹25 crore or less, with a P/E more than twice that of the Nifty 500, or a negative P/E.
- **Small company:** a market value under ₹25 crore, with a P/E more than twice that of the Nifty 500. If the company makes a loss, its price-to-book is checked instead.

Shares with futures and options, members of the Nifty 500 or BSE 500, and companies that listed in the last year are left out.

| Stage | What changes |
|---|---|
| **0** | On the shortlist |
| **I** | 100% margin and a price band of 5% or lower |
| **II** | Delivery-only trading, and the buyer also deposits 50% of the trade value |
| **III** | Trading once a week, and the buyer deposits 100% of the trade value |
| **IV** | As stage III, and the price is not allowed to rise |

The extra money is the Additional Surveillance Deposit. The exchange keeps it for a month and then releases it on a published date.

The list is drawn up every quarter from the latest results, and stages are reviewed every month. GSM had six stages until November 2019, and a few shares on NSE's list still carry the older stage VI label.

## Other labels you may see

- **ESM (Enhanced Surveillance Measure)** covers companies worth less than ₹1,000 crore. Stage I means 100% margin and delivery-only trading in a 5% band (2% if the share was already in one). Stage II means a 2% band, with trading through periodic auctions.
- **IBC** marks companies going through insolvency.
- **F&O ban** is different. It means open positions in a share's futures and options have passed 95% of the allowed limit, so traders can only reduce them until the level falls.

## What it means for you

**If you already own the share,** you still own it and can still sell it. In a delivery-only stage you can only sell shares that are in your demat account, and you cannot buy and sell on the same day. In GSM stages III and IV you may have to wait for the weekly trading day, and a narrow price band can leave an order unfilled.

**If you want to buy,** keep the full amount ready, plus the deposit in GSM stage II and above. Your trading screen shows an alert before the order goes through. Read it, and look up the reason before you confirm.

**In both cases,** check the company's recent announcements and results. The list tells you the price has moved unusually or the accounts are small. It does not tell you why.

## Check a share

Our [ASM and GSM list](/surveillance) shows every share on NSE's lists with its stage and the date of the list. Stages can change with one day's notice, so look again on the day you trade.`,
};
