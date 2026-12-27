# Global markets as a site of its own

Asked for on 28 Dec 2026: "the global markets are just squeezed in the market pulse page, what i wanted
was proper page and detailed and more information like a proper website for all different markets like we
have for our indian stock website".

## What is wrong today

- The way in is a row of country chips on Market Pulse. There is no Global item in the main menu.
- Each country is one page (the US one is 11,000px on a desktop, 27,700px on a phone).
- About 25 companies a country, 398 in all. The Indian side covers every listed stock.
- No screener, movers, sectors, results calendar or company comparison outside India.
- Company pages have no profile, ownership, or insider dealing.

## Map

Main menu gets "Global". Every page below carries one section bar.

| Address | Page |
|---|---|
| `/global-markets` | World today: regions, biggest moves, sectors, next results, all countries |
| `/global-markets/screener` | Every company in the table, filtered and sorted by the database |
| `/global-markets/movers` | Rises, falls and most traded, by country |
| `/global-markets/sectors`, `/sectors/:sector` | The eleven sectors worldwide |
| `/global-markets/results` | Who reports next, by day |
| `/global-markets/lists/:list` | Named lists: largest, highest yield, near a year's high and so on |
| `/global-markets/compare` | Countries compared (exists) |
| `/global-markets/compare-companies` | Up to four companies side by side |
| `/global-markets/:market` | Country overview, cut to what fits one read |
| `/global-markets/:market/stocks`, `movers`, `sectors`, `results`, `economy` | The country's own pages |
| `/global-markets/:market/:company` | Full page for every company in the table |

Market Pulse goes back to being about India, with one line of world cues that links here.

## Data

- New table `world_stocks`: one row per listed company, about 5,000 (US 1,000, ten large markets 200,
  the rest 100). Written daily by `sync-world {"step":"stocks"}` from Yahoo's ranked lists: one call per
  market and sector, about 340 a day.
- One listing per company per market; overseas receipts and cross-listings are left out; `home` marks the
  one listing that counts in world lists, so TSMC is not counted twice.
- `world_instruments` keeps the deep figures and is filled for these companies too, largest first, by the
  loops that exist (accounts every 14 days outside the hand-picked list).
- The UAE is not in the ranked lists, so it keeps its hand-picked companies.
- Three runs a day (03:10, 15:30 and 22:30 IST), after the Americas, Asia and Europe have closed. A market that
  is trading when a run finds it keeps the rows it has, so every stored day is a whole one.
- A list that fails, comes back at under half its size or has no exchange rate leaves its market as it was, and
  that run adds and drops no company anywhere. `freshness.sh` watches the stalest market, not only the newest row.
- A company keeps its address for as long as it is listed.

## Rules kept

Data only: no ratings, targets, estimates or verdict colours. No text copied from Yahoo's company
descriptions, only facts. No news feed in this round. SEC EDGAR waits for the user's contact-email yes.

## Order

1. Shared parser and tests, migration, sync step.
2. Section bar, menu, world home, Market Pulse clean-up.
3. Screener, movers, sectors, results, lists.
4. Country sub-pages; shorter overview.
5. Company pages: any company in the table, profile, ownership, insider dealing.
6. Prerender, sitemap, llms.txt, tests, full CI, visual check in both themes and on a phone.

Deploy only when the user says so: migration, functions, `stocks` step, then the site build.
