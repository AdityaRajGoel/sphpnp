# Data feeds: what is collected, what is unused, what can be added

Written 27 October 2026, from the code and AnythingMCP's adapter catalog (v0.50.0). Live
checks of the source sites are pending: see "Still to measure".

## Collected but not shown

| Data | Written by | Read by | Feed it could become |
|---|---|---|---|
| `pledge_snapshots`: promoter pledges per shareholding filing | `sync-market-data` | nothing | Rising-pledge watch: companies whose pledged share of promoter holding went up since the last filing |
| `nse_result_filings`: every results filing with its XBRL link | `sync-announcements` | nothing | Results-filed-today feed, and a results calendar |
| `nse_announcements` | `sync-announcements` | the ticker strip only | Announcements page and per-company feed |
| `nse_corporate_actions` | `sync-announcements` | the ticker strip only | Ex-date calendar (dividend, bonus, split, buyback) |
| `shareholding_pattern` | nothing | nothing | Empty table; drop it or fill it |

All are already exposed as AnythingMCP tools (`infra/vps/anythingmcp/tools.json`), and
`stock_event_feed` joins them with insider trades, bulk/block deals, SEBI actions and
surveillance flags into one timeline per stock. The same SQL can back a page or a
Telegram alert.

## AnythingMCP adapters worth installing

From the 561 adapters in the catalog, the ones relevant to an Indian broker:

| Adapter | Key | What it adds | Note |
|---|---|---|---|
| `finnhub` | `FINNHUB_API_KEY`, already held | quotes, profiles, news, earnings, 22 tools | coverage of NSE symbols depends on the plan |
| `twelve-data` | `TWELVEDATA_API_KEY`, already held | quotes, time series, technical indicators, 19 tools | |
| `serpapi` | `SERPAPI_API_KEY`, already held | Google Finance and Google News results, 11 tools | metered; `sync-google-finance` already budgets it |
| `apify` | `APIFY_API_KEY`, already held | run ready-made scrapers, 12 tools | how `sync-ipo-details` already reads pages |
| `tradingview` | a TradingView login (OAuth) | screener for India, financial history, analyst forecasts, earnings, dividend and economic calendars, 35 tools | for research inside Claude; its terms are unlikely to allow republishing on the site |
| `fxmacrodata` | none for USD, key for INR | central-bank rates, macro release calendars | |
| `coingecko`, `binance`, `coinbase` | none | crypto prices | only if crypto content is wanted |

Installing one is a click in the AnythingMCP catalog, then assigning it to the `sphpnp`
MCP server; no code. These call the vendor directly, so they are research tools for an
AI client, not data the site stores.

## What the endpoint discovery found (27 Oct 2026)

`scripts/discover-endpoints.mts` loaded 23 source pages in Chromium from a residential IP,
recorded each page's own JSON requests (HARs analysed with REA), and re-requested every one
with a plain fetch. Findings that matter, each re-checked from the VPS:

| Source | Endpoint | Plain fetch | Use |
|---|---|---|---|
| InvestorGain GMP table | `webnodejs.investorgain.com/cloud/v2/report/data-read/331/...` | yes | **In use** by `sync-ipos`; the headless browser stays as its fallback. Its GMP column is not stored (see below) |
| Chittorgarh IPO lists | `webnodejs.chittorgarh.com/cloud/report/data-read/82/.../{mainboard,sme}/0` | yes | **In use** by `sync-ipos`; the whole calendar year, not the first 50 rows |
| InvestorGain | `.../cloud/v2/ipo/ipo-url-lists` | yes | 2,175 IPOs since 2019 (name, slug, open/close dates): a backfill source |
| Screener.in | `/api/company/<id>/chart/?q=Price-DMA50-DMA200-Volume&days=365` | yes | price, 50/200-DMA and volume history per company |
| Tickertape | `gms-api.tickertape.in/quotes/IN/latest?sids=...` | yes | batch live quotes by Tickertape id |
| AMFI | `/api/latest-nav-category?mfid=all` | yes | category list only; NAVs still come from NAVAll.txt |

No JSON behind: SEBI offer documents, BSE (home, announcements, quote, public issues),
NSDL FPI, Moneycontrol IPO, MCX market watch (it needs a browser, see `host-mcx.mts`).
NSE pages refuse a headless browser outright (HTTP/2 protocol error); the NSE APIs the
syncs already call are unaffected. Nifty Indices timed out.

Re-run after a source breaks: `node --experimental-strip-types scripts/discover-endpoints.mts`
(or the `discover-endpoints.yml` workflow); `DISCOVERY_TARGETS` takes a JSON list of pages.

## Search and Ask AI

`site_index` holds one row for everything on the site that has a name: companies in India and abroad, mutual funds and
their categories, ETFs, indices, commodities, currencies, coins, gold bonds, companies with listed bonds, IPOs, unlisted
companies and directors,
each with the page it has. `sync-market-data {"dataset":"site_index"}` rebuilds it at 04:15, before the nightly site build, from the
tables the other jobs fill (`_shared/site-index-read.ts` reads, `_shared/site-index.ts` makes the rows). It keeps the old
list when fewer than 5,000 names come back, which would mean a table was read empty.

- **Site search** (`src/components/search`, Ctrl or Cmd with K, or `/`): calls the database function `search_site`. The
  site's own pages, tools and guides come from the list in `_shared/site-pages.ts`; a test holds that list to the menu,
  the routes and the guides, so a new page has to be added there.
- **Ask AI**: `_shared/assistant-lookup.ts` works out what a question names (`match_site_names`), reads the stored
  figures on each and puts them, with their dates, first in the prompt. The links under an answer come from that lookup,
  never from the model. A follow-up that names nothing is taken to be about the last question. What people ask is not logged.

First deploy, in this order: the migration `20261229120000_site_index.sql` (after the fund and bond ones), copy the
functions, fill `directors` (`20261229170000_directors.sql`, then `sync-stock-filings {"dataset":"directors"}`, which
works from filings already stored), run the dataset once, then build the site. Without the `directors` table the dataset
fails and the old list stays. Until the table is filled the search lists the site's pages only and
Ask AI answers as it did before.

The company-bond rows came later, with `20261230140000_bond_search.sql`. Release that migration and the functions using
`_shared/site-index.ts` together, then rebuild the list.

## Bonds

`/bonds` and its five lists read `nse_bonds`, `nse_gold_bonds` and the view `nse_bond_summary`. `sync-market-data` with
`{"dataset":"bonds"}` fills them at 17:25 on trading days from four NSE files, listed at the top of `_shared/nse-bonds.ts`.

First deploy, in this order: migration `20261229110000_nse_bonds.sql`; copy `sync-market-data/` and `_shared/nse-bonds.ts`;
run the dataset once; install the cron line and `freshness.sh`; then build the site.

- Only a day's traded bonds get a price. NSE also sends an old price for the others, without its date, and that is not stored.
  `nse_bond_trades` keeps one row per bond per day it traded, because NSE has no open history of them.
- Prices include accrued interest. Yields are worked out in `src/lib/bonds.ts` (30/360, interest twice a year)
  for government and state bonds only: NSE has no interest dates for company bonds.
- The credit rating in the company list is from the listing day and can be years out of date, so it is not stored.
- About 35 old government bonds are missing from `DEBT.csv`. Their coupon and year come from the name, without a full date.
- `maturityDate` in the gold bond list is a broken piece of the symbol, so the month is read from the symbol.

## ETF pages

`/etfs/<symbol>` shows an ETF as a fund (NAV and returns from AMFI) and as a share (price and trading from NSE). The two
halves are joined by ISIN: NSE's list `eq_etfseclist.csv` goes into `nse_etf_list`, and `mf_tidy()` writes the symbol on
the matching `mf_schemes` row. `etf_overview` is the one view the page, the search and Ask AI read.

First deploy, in this order: migration `20261229130000_etf_pages.sql`; copy `sync-market-data/`, `sync-mf-schemes/` and
the changed `_shared` files; run `{"dataset":"etfs"}`, then `sync-mf-schemes` with `latest` and each look-back part; then
build the site.

- Unit splits: a fund that splits one unit into ten looks as if it lost 90%. `_shared/unit-splits.ts` (charts) and
  `mf_tidy()` (stored look-backs) divide the older figures. A step of 5, 10, 20, 50, 100 or 1,000 counts as a split; 2 for 1
  does not, because a fall by half cannot be told from one.
- AMFI writes NAV 0 for a merged fund. Those rows are dropped, not shown as a 100% loss.
- NSE's board stamps yesterday's date on whatever NAV it has. `navDay()` uses AMFI's own date when the figure is the same.
- `etf_overview` sets the price beside AMFI's NAV of the same day as soon as AMFI has it (`20261229200000_etf_same_day_nav.sql`);
  until then it is the NAV of the trading day before.

## REITs and InvITs

`/reits` and `/reits/<symbol>` read the view `trust_overview` and the tables `nse_trusts`, `nse_trust_prices` and
`nse_trust_payouts`. `sync-market-data` with `{"dataset":"trusts"}` fills them at 19:40 on trading days: prices from the
daily file (series RR and IV, which `eq_eod` leaves out), payouts from NSE's corporate actions, one request a trust.

First deploy, in this order: migration `20261229150000_nse_trusts.sql`; copy `sync-market-data/` (it has a second file,
`trusts.ts`) and `_shared/nse-trusts.ts`, `_shared/trust-text.ts`; run the dataset once; then once for each 90 days of
older prices with `{"dataset":"trusts","from":"2024-01-01"}` and so on; install the cron line and `freshness.sh`; then
build the site.

- The payout wording is free text. `parsePayout` keeps the total and drops the split when the parts do not add up.
- "Return on capital" in a filing is counted as other income: some filings mean "of" and others do not.
- For a market holiday NSE serves the file of the trading day before again, so only rows dated the day asked for are kept.
- NSE returns the last twenty actions of a trust and at most seventy trading days of prices an answer.

## NPS schemes

`/nps/<scheme>` puts a scheme's plans on one page beside the same scheme of the other managers. The grouping and the
address come from the scheme names in `_shared/nps-text.ts`; there is no table for it.

- Asset class A was discontinued on 16 January 2026 and its NAV set to a flat 10, which read as a loss of up to 58%.
  The view `nps_scheme_returns` ends those records on the last real NAV (`20261229140000_nps_closed_schemes.sql`).

## Mutual fund pages

`/mutual-funds/<fund>` puts a fund's direct and regular plans on one page. The address, group and category
are columns of `mf_schemes` (`slug`, `fund_group`, `fund_category`), written by the daily `sync-mf-schemes`
`latest` part from `_shared/mf-funds.ts` and `_shared/mf-category.ts`.

First deploy, in this order: migration `20261229100000_mf_fund_pages.sql`; copy `sync-mf-schemes/` and
`_shared/mf-funds.ts`, `_shared/mf-category.ts`; run `sync-mf-schemes` with `{"part":"latest"}` once; then build
the site. The sitemap and the page writer stop the build on purpose while no fund has an address.

- `scripts/lib/fund-routes.mjs` writes one small saved page per fund, without a browser.
- The NAV chart, yearly returns and risk figures come from `fetch-mf-history` (mfapi.in, cached six hours), asked for
  only on a reader's own visit: never by a crawler or the site build. The function checks too, because some crawlers
  give their name only in the request.
- A plan whose NAV is more than 31 days behind the usual date is wound up, so it gets no page and is left out of medians.
- AMFI marks ETFs direct or regular at random, so ETFs are compared with every ETF of their kind. Other funds are
  compared within the same plan, because a direct plan costs less.
- About 50 funds have several plans of one kind. The page opens on the one with the longest record and lists the rest.

## Monthly datasets (AMFI, NSDL, CDSL)

`scripts/host-monthly-data.mts` (cron `jobs/host-monthly.sh`, daily 20:40 IST) fetches from the host and
posts to `sync-monthly-data`; parsers are `_shared/monthly-datasets.ts` (tests: `src/test/monthly-datasets.test.ts`).
`--backfill` loads 25 months of AMFI and three years of FPI. xls decoding uses the `@e965/xlsx` devDependency
(patched SheetJS 0.20 build; the unmaintained `xlsx` on npm carries known CVEs).

| Table | Source | Notes |
|---|---|---|
| `amfi_mf_monthly` | `portal.amfiindia.com/spages/am<mon><yyyy>repo.xls`, first sheet | folios, mobilised/redeemed/net flow, AUM per scheme category; read by header text; `grp` = Equity/Debt/Hybrid/Solution/Passive/Other (index funds and ETFs one bucket across the Oct 2025 recategorisation) |
| `amfi_sip_monthly` | `www.amfiindia.com/mutual-fund` (server-rendered tables) | contribution per month back to Apr 2016; accounts, new/discontinued SIPs, SIP AUM for the current financial year only |
| `fpi_monthly` | NSDL `Reports/Yearwise.aspx?RptType=6` (year via ASP.NET postback) | net investment INR crore by equity, debt (general/VRR/FAR), hybrid, MF schemes, AIF; `partial` marks the running month |
| `depository_accounts` | `cdslindia.com/About/OurBusiness.aspx` | CDSL investor accounts as of its update date; the page shows only the latest figure, so history accrues from the first run. NSDL's depository site (`nsdl.co.in`) times out from here |

## GMP publication

No GMP is published for any IPO, listed or not. SEBI's advisory of 16 Dec 2026
(HO/49/14/17(50)2026-CFD-POD1/I/28018/2026, sent to NSE members on 23 Dec) tells registered
intermediaries and their agents not to publish GMP "and any related information". Collection
stopped on 24 Dec 2026; the rows in `ipo_gmp_snapshots` are kept, private.

- `20261224120000_gmp_withdrawn.sql` leaves `ipo_gmp_snapshots` readable by the service role only,
  and takes grey market headlines out of `ipos.news`.
- `_shared/ipo-publication.ts` empties the old GMP fields in `fetch-ipos` and again in the page's own
  loader, and drops GMP lines, sections and headlines from third-party text. Good manufacturing
  practice ("WHO-GMP plant") is not mistaken for it.
- The ticker, news feeds, page titles, descriptions and the assistant carry no GMP figures.

## IPO prospectuses (27 Dec 2026)

`ipo_company_facts` holds one row per IPO: the company's registration number (CIN), statutory auditors,
board, the count of legal cases, what the money raised is for and what the issue costs, each as printed in
its prospectus. The IPO page shows them under "About the company", "Legal cases disclosed" and in "Full issue
details", where the money tables replace the issue page's own: that source cuts them off after two rows for
about 200 issues, and a table still cut short says so and has no chart.

- **Documents:** the exchanges' own copies, from NSE's list
  (`www.nseindia.in/api/corporates/offerdocs?index=equities|sme`, needs the page's cookie) or the BSE link
  on the issue page. The final prospectus is preferred, then the red herring, then the draft. SEBI's site is
  not used: reusing its content needs written permission.
- **Reading:** `.github/workflows/ipo-prospectus.yml`, daily, runs `scripts/ipo-prospectus.mts` on a GitHub
  machine, since the VPS has no PDF reader. Each document is read twice, as laid-out text (`pdftotext`,
  `_shared/prospectus-board.ts` and `prospectus-cases.ts`) and as ruled tables turned into JSON (PyMuPDF,
  `scripts/prospectus-tables.py` and `_shared/prospectus-cells.ts`).
- **Strictness:** a table with one cell that does not fit is dropped whole. A case count on which the two
  readings differ is dropped too, as is a board on which they name different people (when one reading only
  lost people, the longer stands), a board with a name that one reading found and that stands nowhere else in
  the document, and a board with no one running the company or no independent director
  (that is the second page of a longer table). A blank on the page is preferred to a wrong number.
- **Money:** read from the ruled tables alone (`_shared/prospectus-money.ts`), and kept only when the rows add
  up to the total printed under them. Drafts mostly print `[●]` for the last amount, so they give nothing
  until the red herring or final prospectus is out.
- **Listed rivals:** the "accounting ratios" table sets the issue beside listed companies
  (`_shared/prospectus-peers.ts`, shown as "Listed companies it compares itself with"). Columns are recognised
  by their headings. A company is left out, and counted, when its figures do not follow each other in the
  laid-out text, or when earnings over book value do not give the return printed beside them; a P/E that
  contradicts the price and earnings in its own row is blanked. A name without "Limited" or the like counts
  only when price, earnings and P/E agree, because a table read on over the page can meet one of the company's
  own measures ("Net worth", a date). BSE's zip files carry a header Node refuses; `ipo-prospectus.mts` asks
  again leniently.
  `sync-ipo-prospectus` links a company to its stock page when exactly one NSE company has that name.
- **Largest customers and suppliers:** `_shared/prospectus-trade.ts`, shown as "Who it sells to and buys from". In
  every row of a period, amount divided by share must give the same total, the ten largest cannot buy less than the
  five largest, and two tables of one document must agree; a share of receivables, orders or one region's sales is
  refused. Names are kept only for companies ("Limited", "Inc"), never for a person, and "Customer 1 Pvt." is no
  name. On 29 Dec 2026: customers in 213 of 254 documents that have such a page, suppliers in 177 of 244.
- **Staff:** `_shared/prospectus-staff.ts`, shown as "Who works there". The departments must add up to the printed
  total (192 of 235 documents), and "Total (Administration)" or "Total (A)" is one part, not the company.
- **A second reader:** `scripts/prospectus-mineru.py` reads the customer and supplier pages the first reader could not
  take apart (18 more tables of 102, by hand on 28 Dec 2026), with MinerU. `.github/actions/mineru` sets it up in the nightly
  job in about a minute; a document then takes 7 to 9 seconds, the slowest of five 97. Every figure must also stand in the
  page's own text. When the setup fails the job goes on without it. By hand, set `MINERU_PYTHON`.
- **Links that do not answer:** `www.bsesme.com` does not answer GitHub's machines, so its files are read from
  `www.bseindia.com/corporates/download/`, which holds the same ones (`readableFrom`). When the exchange lists a document it
  does not have (HTTP 404), the next is read and the missing one is asked for again the next night.
- **Whose document it is:** the cover must name the company (`isAbout`). On 29 Dec 2026 NSE's list had Laser Power's
  final prospectus under Happy Steels, and the BSE link given for Cloud Interiors opened Milestone Gears'. The next
  document is tried instead; the wrong address goes into `wrong_urls` and `fetch-ipos` no longer links it.
- **Privacy:** the same tables print directors' home addresses, director numbers and dates of birth. Only the
  name and designation leave the reader, and `cleanReading` in the function refuses digits in a name.
- `sync-ipo-prospectus` stores a later document only when it reads at least as completely as the one before.

## Annual reports (28 Dec 2026)

What a company's annual report says and no structured filing does: foreign exchange earned and spent, sales by region,
how many customers bring a tenth of sales or more, and research spending. Shown on the stock page under "Company
profile" (`SalesByRegion`, `TradingPartners`, `MainBusinesses`) and given to Ask AI and the stock report.

- **Documents:** BSE's copies, at the links the stock page already lists (`stock_profiles.screener`), about 2,370
  companies. Links on NSE's archive and on companies' own sites are not read.
- **Reading:** `.github/workflows/annual-reports.yml`, nightly, runs `scripts/annual-reports.mts` on a GitHub machine: 120
  reports a night, largest companies first, each once. `scripts/annual-report-pages.py` (PyMuPDF) finds the pages and reads
  their columns apart; `_shared/annual-report.ts` reads the figures. `sync-annual-reports` checks them again and stores them in
  `annual_report_facts`.
- **Checks:** foreign exchange must read the same in two of three readings of the page. Regions must add up to the total
  printed under them in both years and come within 12% of the company's own sales, which also settles the unit. Research
  must be capital and running costs that add up. Anything else is left out.
- **What to expect:** of 60 reports tried (23 large companies and a random draw), about four in five gave at least one
  fact. Scanned reports give nothing. The foreign exchange figures are the parent company's alone; sales by region are
  usually the group's.
- **After the reader improves:** run the workflow by hand with "again". `KEEP_PDF` and `--dry` try it on this machine.

First deploy: the migration `20261229180000_annual_reports.sql`, copy `sync-annual-reports/` and the `_shared` files, push the
workflow, then run it by hand once with a limit of 5 and look at the pages before leaving it to the schedule.

## Pages that need a browser (28 Dec 2026)

`host-mcx.mts` and `ipo-browser-scrape.mts` read their pages with Blood Browser
(github.com/context-dot-dev/blood-browser, MIT), which does each in 3 to 6 seconds with a fraction of
Chromium's memory. `infra/vps/jobs/blood-image.sh` builds its image from a pinned release and checksum, and
`scripts/lib/blood-browser.mts` runs it with no rights, no files and no write access. It is young software, so
Chromium stays as the fallback: it starts when the image is missing, a call fails, or an answer lacks what the
job is for. MCX's history backfill and the site's own prerender stay on Chromium (Blood Browser missed about a
third of the words on a stock page).

What it does not change: an address that is refused stays refused. From the VPS, FADA and CDSL answer "you have
been blocked", and AMFI, BSE SME and RBI's DBIE never connect, in any browser. From a GitHub machine AMFI,
FADA and RBI answer but NSE does not.

## NSE filings and ETFs (11 Dec 2026)

Probed from a Mac with Node and a browser UA, no cookie. Fixtures: `src/test/fixtures/nse-filings/`.
All four are `sync-market-data` datasets (cron `sphpnp-sync.cron`, also in the `market-data` pass),
parsers in `_shared/nse-filings.ts` and `_shared/nse-etf.ts`, migration `20261211130000_nse_filings_etfs.sql`.

| Table | Source | Units and traps | Schedule | Shown |
|---|---|---|---|---|
| `nse_sast_disclosures` | `/api/corporate-sast-reg29?index=equities&from_date=DD-MM-YYYY&to_date=...` | shares are shares, `tot*` are % of paid-up capital as strings (".01"); one row per acquirer; `symbol=` filters server-side | 09:40, 12:40, 15:40, 18:40, 21:40 IST, two-day window | stock page: "Substantial acquisitions and sales" |
| `nse_credit_ratings` | `/api/corporate-credit-rating?index=equities` | latest ~400 rows, one per ISIN; `Symbol` is "NOTLISTED" for nearly all, so the stock is matched by equity ISIN or exact name; `symbol` filter ignored | same pass | stock page: "Credit ratings" (listed issuers only) |
| `nse_announcements.symbol` | `/api/corporate-announcements?index=equities&from_date=...` | ~360 filings a day; attachment host is `nseindia.in` here and `.com` in the RSS feed, rewritten to `.com` so both feeds share one row; time is IST wall clock, stored with the RSS feed's convention (labelled UTC) so rows do not flip | same pass | stock page: "NSE announcements" |
| `nse_etfs` | `/api/etf` | price/NAV in rupees a unit, `qty` units, `trdVal` rupees; NAV is the previous day's and is absent for some funds | 17:10 IST weekdays | `/etfs` |

**NSE's clock is Indian time.** The feeds stamp items "28-Dec-2026 21:38:57" with no offset. Until 29 Dec 2026 that was stored as UTC, so every NSE announcement showed five and a half hours late, evening ones on the next day. `parseNseDateTime` now reads it as Indian time, and migration `20261229190000_nse_times_are_indian.sql` moves the stored rows once. Copy `_shared/nse-announcements.ts` and `_shared/nse-filings.ts` with their functions straight after running it; anything the old code writes in between is put right the next time the feed is read.

**A price belongs to a session, not to its refresh time.** Rows are refreshed overnight and at weekends, so `updated_at` can name a day the market was shut. Use `priceSession()` in `src/lib/price-session.ts` for any date shown beside a price.

Already ingested before this pass (no work needed): MWPL (`fo_mwpl`), OI spurts (`fo_oi_spurts`),
most active by value (`market_snapshots`), index constituents, index weights of the Nifty 50 and Next 50
(`index_weights`, monthly; the other indices' weights are PDFs locked against copying, so they are not read), the event calendar (`corporate_calendar`).
Not built: BSE bulk/block and SAST (no public JSON found; guessed endpoints fail), board meetings (duplicates `corporate_calendar`).

## Economy feeds (11 Dec 2026)

Shown on `/economy`, `/economy/rates` and `/regulatory-updates`. All fetched by `scripts/host-economy.mts` (cron `jobs/host-economy.sh`, every 3 hours 08:20-20:20) and written by `sync-economy`.

| Table | Source | Notes |
|---|---|---|
| `rbi_policy_rates` | RBI MPC resolutions and statements (rbi.org.in) | Seeded by migration, Feb 2023 to Dec 2026, a source link on each row. New rows are a reviewed manual insert after each MPC meeting; `sync-economy` logs the "Monetary Policy Statement" release (`monetaryPolicyStatements` in its response) and `freshness.sh` flags a table more than 75 days old. SLR is RBI's current 18.00 |
| `rbi_reference_rates` | `rbi.org.in/Scripts/ReferenceRateArchive.aspx` (FBIL rates, published by RBI) | USD, EUR, GBP per 1; JPY per 100. An ASP.NET form post; a 12-month range answers in one page. Backfill once with `REF_DAYS=400` |
| `fbil_tbill_curve`, `fbil_mibor` | FBIL JSON, `fbil.org.in/wasdm/tbill/fetch`, `ovnmibor/fetchgraphdata/3M`, `termmibor/fetchcommongraph/3M` | Plain HTTP with a Referer, no cookies. The same site's `refrates` graph ends a week before RBI's archive, so reference rates stay on RBI. Found with api-anything |
| `regulatory_updates` | RBI `pressreleases_rss.xml` and `notifications_rss.xml` (10 items each), SEBI `sebirss.xml` (30, mostly orders and appeals), NSE `/api/circulars` (moved to nseindia.in, redirects) | Key (source, url); category from the title, the SEBI URL path or NSE's own field. NSE gives a date, not a time |

### The economy in detail (28 Dec 2026)

`scripts/india-economy.mts` (second step of `jobs/mospi.sh`, weekdays 10:00 and 18:00) makes five reports, four of them from
MoSPI's API, parsed in `_shared/india-economy.ts` and stored by `sync-economy` in `market_reports`:

| Key | Page | From |
|---|---|---|
| `india-growth` | `/economy/growth` | national accounts, quarterly, base 2022-23: GDP, value added by industry, spending |
| `india-prices` | `/economy/inflation` | CPI 2024 (12 kinds, 358 items, 36 states) and WPI 2022-23 (32 groups, about 950 items) |
| `india-industry` | `/economy/industry` | IIP 2022-23, by sector, kind of goods and 23 manufacturing industries |
| `india-jobs` | `/economy/jobs` | Periodic Labour Force Survey, monthly since April 2025; states quarterly |
| `india-accounts` | `/economy/government` | the Union government's monthly accounts since April 2016, from the Controller General of Accounts |

- **The accounts** (`scripts/lib/cga.mts`, `_shared/government-accounts.ts`) are web pages made in Word:
  `cga.nic.in/writereaddata/MonthAccount/<month><year>/`, with `DATA` (beside the Budget), `DTL1` (receipts, spending,
  deficit) and `DTL3` (taxes). They hold typing slips, so a month that does not fit its running total is settled from
  the totals after it, and a report whose deficit differs between two pages is not stored. Closed years are kept from
  our own stored report: the first run reads nine older years, every later one three pages.

- **Terms:** [mospi.gov.in/CopyrightPolicy](https://www.mospi.gov.in/CopyrightPolicy) allows reuse, commercial use
  included, with prominent credit. Figures we work out must be marked as ours and not shown as official, which
  is what the `ours` line of `IndiaPage` does: shares, growth in spending, and every wholesale change (the API
  gives only the wholesale index).
- **Traps:** the CPI calls refuse more than 100 rows a page and the others more than 200, with HTTP 400. The
  national accounts call needs `account_code`. An unpublished month answers 200 with no rows. States' monthly
  unemployment does not exist, only quarterly.
- A report with a part missing is not stored, so the last whole one stays.

## MCX (probed 11 Dec 2026)

All via `scripts/host-mcx.mts` (a browser, then `fetch()` inside a loaded mcxindia.com page), posted to `sync-mcx`, parsed in `_shared/mcx-extras.ts`. Since Dec 2026 `GetDateWiseBhavCopy` 404s without `X-Requested-With: XMLHttpRequest`; the old backfill needed that fix.

| Dataset | Endpoint | Table | Job |
|---|---|---|---|
| Futures live | `/market-data/market-watch/GetMarketWatch?culture=en` (5,194 rows incl. options; FUTCOM kept) | `mcx_futures_daily` | cron every 5 min |
| Futures + options EOD with OI | `/market-data/bhavcopy/GetDateWiseBhavCopy?InstrumentName=FUTCOM\|OPTFUT&fromDate=DD/MM/YYYY` (OPTFUT ~17k rows/day; ~1,200 with OI or volume kept; OI/volume in lots, value in lakhs) | `mcx_futures_daily`, `mcx_options_daily` | `MCX_MODE=eod`, nightly, last 4 weekdays |
| PCR, OI history | computed in SQL: views `mcx_pcr_latest`, `mcx_pcr_daily`, RPC `mcx_oi_series` | - | - |
| Spot | `/GetSpotMarketPrice?culture=en` (30 rows; `change` read as percent) | `mcx_spot_daily` | with the live run |
| iCOMDEX (12 indices) | `/market-data/mcx-icomdex-indices/GetMCXIComdexIndexDetailsFilter?instrument_Identifier=0` | `mcx_index_daily` | with the live run |
| Expiry / tender calendar | `/market-data/contractavailablefortrading/StaggeredProductDetailsCurrent?InstrumentName=FUTCOM&...` | `mcx_contract_calendar` | eod |
| Who trades (own account, clients, algorithms; share of traded value per commodity) | `/market-data/pro-cli-details/GetProCLI?currentPage=N&selectdate=YYYY-MM-DD` (15 a page, 32 commodities) | `mcx_traders_daily` | eod |

Not published as data: lot size, tick size and margin % (no endpoint; MCX shows lot size only on product pages, margins are SPAN files). MCX's own PCR endpoint (`GetExpirywisePutCallRatio`) returns only the top 5, so PCR is computed from stored open interest. The option chain page makes no request of its own; the chain is built from stored bhavcopy rows. Option and futures-OI history start when the nightly job first runs; `MCX_BACKFILL_FROM=... MCX_BACKFILL_KINDS=FUTCOM,OPTFUT` fills back.

## Company profile, news and filings, /updates (11 Dec 2026)

Migration `20261211170000_company_profile_news.sql`. Nothing here is a new paid or gated source.

| Dataset | Source | Table / reader | Job |
|---|---|---|---|
| Company profile: website, registered office, IR email, registrar, CIN, auditors, board | BSE `CorpInfoNew/w?scripcode=` and `ComHeadernew/w?quotetype=EQ&scripcode=` (industry path). Node with BSE Referer/Origin works; Deno 403s | `company_profiles`, `company_directors` -> `CompanyProfileCard` | `scripts/host-company-profile.mts` via `jobs/host-company-profile.sh`, daily 02:10 IST; `sync-company-profile` plans only stocks not checked in 7 days (weekly pass, ~2 requests a stock at 1/s), skips an unchanged profile (content hash) |
| Per-stock News and filings | `nse_announcements` (categorised by subject, `lib/announcement-category.ts`), `nse_result_filings` (XBRL; matched on company name, it has no symbol column), `corporate_calendar` (board meetings), `stock_news` (headline, publisher, link) | `NewsFilingsTimeline`; `useNextBoardMeeting` feeds the stock header chip | existing syncs |
| /updates hub | `nse_announcements`, `bse_announcements`, `regulatory_updates` (RBI, SEBI, NSE circulars) | `lib/updates-hub.ts`, `UpdatesPage` | existing syncs |
| Pledge trend | `nse_shareholding_filings.promoter_pledged_pct`, falling back to `pledge_snapshots` | `PledgeTrend` | existing |
| Valuation sentence | `index_valuation_daily` (full history, paged) | `ValuationSentence` on /indices | existing |

Traps. Website URLs are company-typed free text: `normalizeWebUrl` keeps only plain http(s) hosts and the card re-checks at render. A BSE answer with empty tables never overwrites a stored profile (ingest returns 502). Announcement categories are matched on the subject only, so the same patterns run in the browser and as `ilike` filters on the hub; "Routine notices" (lost certificates, newspaper copies, trading-window) are hidden unless asked. No Economic Times, Mint or other publisher feed is used (their terms forbid it); Google News stays on the stock page only. The hub reads page n as the newest (n+1) x 40 rows of each stream, so it stops at page 25 (PostgREST's 1,000-row cap); older items are reached by narrowing the filters. Freshness checks: "Company profiles (BSE)" in `freshness.sh`.

## Unlisted companies and smaller listed stocks (24 Dec 2026)

| Table or job | Source | Notes | Schedule |
|---|---|---|---|
| `unlisted_company_news` (`sync-unlisted-news`) | Google News RSS searches by company name, and `bse_announcements` rows from listed companies that name it | Headline, publisher, date, link and a topic (orders, deals, results...) only. The company must be named in the headline; share-price tips and dealer posts are dropped. Google answers HTTP 429 to fast searches (after five companies on 24 Dec 2026), so four companies are read an hour, 8 s apart, and a 429 ends the run | hourly, whole list about once a day |
| `unlisted_profiles`, web facts (`sync-unlisted-web`) | Wikidata, Wikipedia and the company's own website | Up to three paragraphs quoted from the company's about page, and a link to its annual reports or investor page. Checked names and websites are in `_shared/unlisted-seeds.ts` | 30-day refresh |
| `sync-fundamentals` with `{"universe":"rest"}` | NSE results filings (XBRL) | Listed stocks outside the 750 in the screener. A small batch each run, so the first pass takes about nine days | every 15 min |
| `sync-screener-in` | Published company statements | Uses the standalone page when the consolidated one has stopped updating | unchanged |

## Deeper company facts (25 Dec 2026)

| Table or job | Source | Notes | Schedule |
|---|---|---|---|
| `stock_filings` (private queue), `stock_filing_facts` (`sync-stock-filings`) | NSE integrated results, governance and sustainability filings (XBRL) and shareholder voting results | Kinds: `segments`, `governance`, `related_parties`, `sustainability`, `votes`. NSE's separate governance and related-party lists stopped at the end of 2024; both are read from the combined filing. Directors' PAN and date of birth are in the governance file and are never read, stored or shown; relatives in related-party deals are not named | 23:10 IST daily. First fill: `list` with 600 days, `votes` with 400 |
| `listed_board_seats` (view) | the governance rows above | Links a director's seats on other listed companies by DIN | live |
| `company_event_filings` (private queue), `company_events` (`sync-stock-filings {"dataset":"events"}`) | NSE's structured announcements (`/api/XBRL-announcements`, XBRL): orders won, acquisitions, new companies, sales, mergers, agreements, plants, launches, licences | Types `para-b`, `Reg30` and `agr`; `award` (orders) was folded into `para-b` on 20 Jun 2026 and is read with `"old":true`. Form names differ before May 2026. Amounts are filed in rupees, lakh, crore or a foreign currency under one label, so each is checked against the filing's own text and left out when the two disagree. A private person is never stored as a customer. NSE answered 403 after about 700 documents in one evening: keep the 350 ms gap and let a refusal end the run | 23:10 IST daily, last 4 days. First fill: windows of at most 62 days with `"days":60,"back":N,"old":true` |
| `ipo_pipeline.symbol`, `ipo_pipeline.links` (`refresh_ipo_pipeline_links()`, called by `sync-ipo-pipeline`) | `nse_securities`, `site_index`, `stock_filing_facts` (`related_parties`) | The share page of a company that has listed since it filed (it is then marked launched), its unlisted-company page, and the listed company that files it as a subsidiary, associate, joint venture or parent. Whole names only | daily, with the pipeline |
| `src/data/foreign-parents.ts` | Kept by hand from related-party filings (`stock_filing_facts`) | Indian companies whose own filing names a parent listed abroad, joined both ways with the foreign company pages. **A name match alone is not enough**: read the filing before adding one | by hand |
| Theme pages (`src/data/themes/*.ts`) | Kept by hand from filings | Each company is there for a filed product line (`stock_filing_facts` segments, `company_revenue_lines`) or a notice, and the page reads the share and the figures live. **Official figures (PIB and ministries) carry their own date and need a look every quarter**; a placement whose filed line disappears shows no share | by hand |
| `counted_orders`, `company_order_totals` (views) | `company_events` | Orders announced in twelve months, by company. An order announced again within 180 days counts once and a lowest bid not at all; the same rules are in `_shared/order-rules.ts` | live |
| `company_yearly_sales`, `company_order_sizes` (views) | `stock_statements` (`yoy_results`), `counted_orders` | A company's latest full year of sales, and each order's value as a share of it | live |
| `daily_editions` (`sync-market-data {"dataset":"daily_edition"}`) | Our own tables: index closes, breadth, `market_flows`, `eq_eod`, `counted_orders`, `deal_history`, `stock_result_dates`, `corporate_calendar`, `ipos` | One row of figures per NSE session, for `/daily`. The last 10 days are worked out again on every run, because flows, deals and filings arrive after the prices; `"since":"YYYY-MM-DD"` goes further back. Highs and lows need a year of prices, so they start in mid-September 2026. The sentences are written in the browser from these figures | 09:30, 19:00 and 00:15 IST |
| `traded_value_ratios` (view) | `eq_eod` | The day's traded value against the average of the 20 sessions before it, for the "Unusual trading (5x average)" screen. Shares only: ETFs trade in the same series and are left out. NSE's own volume-gainers ratio divides by a week that includes the day itself, so it can never pass about 5 and the "5x" list stayed empty | live |
| `institution_holding_changes` (view) | `stock_profiles.shareholding`, `nse_securities` | FII and DII holding at the latest quarter end against the quarter before, for `/screens`. Companies that file half-yearly, or are a quarter behind, are left out | live |
| `holding_streaks` (view) | `stock_profiles.shareholding` | Quarters in a row in which FII, DII or promoter holding rose or fell, newest first, for the share pages and `/screens` | live |
| `results_season` (stored view, refreshed at 20 past every hour) | `stock_statements` (`quarter_results`), `screener_stocks`, `stock_lite_metrics` | Each quarter's sales and net profit by sector against the same companies a year before. Both columns must be on one basis; sales that jump fourfold are left out; lenders are added up apart | live |
| `stock_period_returns` (stored view, refreshed 19:45, 01:00 and 08:00) | `eq_eod`, `fundamentals_corporate_actions`, `nse_securities` | Price change over 1 week to 1 year on the gainers and losers lists. Split and bonus adjusted; a period with a demerger, a rights issue or an unexplained jump is left empty | 20270101100000 |
| `market_activity_daily` and the view `market_activity_months` (`sync-market-data`, dataset `market_activity`) | `archives/equities/mkt/MADDMMYY.csv` | Value and number of trades on the cash market and total market value since January 2016, on `/markets/activity`. The file is published in the evening; weekend sessions are not read | 20270102100000 |
| `index_span_closes` (view) | `index_month_closes`, `index_valuation_daily` | Every NSE index over 3 months to 10 years on `/indices`, to the last month end | 20270102110000 |
| views `industry_moves` and `ipo_lock_ins` | no feed: worked out from `listed_company_figures` with `stock_period_returns`, and from the issue pages in `ipos.details` | `/markets/industries`; anchor lock-in dates on `/calendar` | 20270102130000 |
| `index_month_closes` and the view `index_months` | `ind_close_all_DDMMYYYY.csv`, one file a month from Dec 2015 to Aug 2024 (`sync-market-data`, dataset `index_months`, run by hand until `wrapped`) | Month-by-month tables on `/indices/*`, `/markets/returns-by-year`, `/global-markets/moves-together`, `/past-value-calculator` | 20270101110000 |
| `results_up_runs`, `dividend_year_runs` (views) | `stock_statements` | Quarters in a row of higher sales and profit, and years in a row with a dividend, for `/screens` | live |
| `large_holder_changes` (`sync-market-data {"dataset":"large_holders"}`) | NSE, the same Regulation 29 answer as `nse_sast_disclosures`, a week at a time | One row per filing for `/large-holders`. A private person or family trust is stored without a name (a table constraint enforces it); where the words do not settle it, the holder is treated as a person. `since` reaches back up to 14 months | in the `market-data` pass |
| `/calendar`, `/connections` | Everything above that carries a date or names another company | Read live by the page; nothing is stored for them | live |
| `src/data/shares-abroad.ts` | Kept by hand from the depositary filings | The five Indian companies whose shares trade in New York, and how many Indian shares one American share stands for | by hand |
| `directors` (`sync-stock-filings {"dataset":"directors"}`) | the governance rows above; no call to NSE | One row a person, told apart by director number, never by name: 330 names belong to two or more people. The number is a key and is not shown. An address, once given, stays with its person. `/directors/<name>` is prerendered and in the sitemap only for people on two or more boards | after the filings, when a new board report has been read |
| `unlisted_registers`, source `lei` (`sync-unlisted-registers`) | Global LEI Index (GLEIF), CC0, no key | Legal name, CIN, registered office, parent companies. Matched on the CIN, else on the exact legal name. 72 of 95 companies matched | Sundays 07:10 IST |
| `unlisted_registers`, source `mca` | Company Master Data, Ministry of Corporate Affairs, on data.gov.in | Needs the free `DATA_GOV_IN_API_KEY`; skipped without it. The register has no download beyond a 2015 Goa file. Government Open Data License - India: the provider, dataset, address and licence must be credited, which `RegisterFacts` does | with the LEI run |
| `unlisted_registers`, source `annual-report` (`.github/workflows/unlisted-reports.yml`, `scripts/unlisted-reports.mts`) | The newest annual report on the company's own investor page | Foreign exchange earned and spent, large customers and research, by the reader used for listed companies. One page and at most one document a company, only where its robots file allows it, and nothing older than two years before the last full one. On 29 Dec 2026, 37 companies had an investor page and about half of those pages linked a report; scanned reports keep only their address | 4th of each month, 00:50 IST |
| `unlisted_company_news`, kind `filing` | NSE debt-segment announcements (`{"dataset":"filings"}`), BSE through `scripts/host-unlisted-filings.mts` | Only companies with listed bonds file there: seven of ours | 19:05 IST daily |

Left out on purpose: ICRA (its terms forbid collecting from the site), Zauba Corp and Tofler (their terms or robots file refuse it), and the Ministry's own search page (refuses servers).

First deploy of orders, deals and directors, in this order: migrations `20261229160000_company_events.sql` (it also marks
the yearly reports to be read again, for the business sections) and `20261229170000_directors.sql`; copy
`sync-stock-filings/` and the `_shared` files; run `{"dataset":"directors"}`. The nightly job then fills the history by
itself: `{"dataset":"events","history":true}` lists the three weeks before the oldest announcement held, about 500
filings a night, until 400 days are in. NSE began refusing the announcements list (403) after some 700 documents in one
evening on 28 Dec 2026, so don't rush it. The history must grow without gaps: the site takes the oldest filing's day as
the first day covered (`_shared/event-coverage.ts`) and says "since" that day until a year is in.

### Owners in full, margin funding and share sales (30 Dec 2026)

| Data | Written by | Shown on | Notes |
|---|---|---|---|
| `nse_shareholding_filings.detail` | `sync-nse-disclosures` | stock page, Shareholding | From the same XBRL as the pledge: number of shareholders, the public's shares by group, the foreign limit, and institutions and companies with 1% or more. PANs are never read; individuals and promoters are never named. The split is left out when its groups are over 0.1 points from the public total |
| `nse_margin_funding`, `nse_margin_funding_totals` | `sync-nse-extras` | stock page, Trading; `/markets/borrowing` | `mrg_trading_DDMMYY.zip`, a day behind, Rs lakh, 90 days kept. The newest file can be cut short for a while: it is refused and tried again |
| `nse_share_lending` | `sync-nse-extras` | stock page, Trading; `/markets/borrowing` | `SLBM_BC_DDMMYYYY.DAT`, same evening, 90 days kept. No heading line; prices are the fee for one share until it goes back. Series with the same return day are added together. A line whose average fee falls outside its own high and low is left out |
| `nse_margin_rates` | `sync-nse-extras` | stock page, Trading | `C_VAR1_DDMMYYYY_6.DAT`, the last of the day's six files, newest day only. Total = value at risk + extreme loss + extra |
| `nse_share_issues` | `sync-nse-extras` | stock page, filings | Newest 100 QIP and 100 preferential issues a call. The amount is left out when it is over 2% from shares times price: about one preferential row in ten is mistyped |
| `us_drug_records` | `sync-us-drugs` | stock page, filings (35 drug makers); `/us-drug-approvals` | openFDA (public domain, no key), five years, Tuesday and Friday. Companies are matched by the names in `_shared/us-drugs.ts`, kept by hand: add a subsidiary only when its parent names it in a filing. An unclassified recall has no number yet, so its event and product stand in |

Apply the migrations of 31 Dec 2026 before the functions and before the site. Without the `detail` column the pledge read is skipped silently; without `sec_companies.pay` and `stakes` the company pages lose every section that comes from the SEC. To fill in history, call `sync-nse-extras` with `{"dataset":"margin","days":90}` until `marginRows` is 0, and with `{"dataset":"issues","from":"DD-MM-YYYY","to":"DD-MM-YYYY"}` for older preferential issues (the QIP list takes no dates).

## Foreign markets, commodities, currencies and crypto (27 Dec 2026)

Everything is stored in `world_instruments`, one row per page under `/global-markets/<market>/<item>`, so readers, crawlers and the site build never cause a call to Yahoo. The list of markets and items is `_shared/market-catalog.ts`. The live price on a page still comes from `fetch-market`, which the server keeps for a few minutes.

| Step of `sync-world` | Source | Notes | Schedule |
|---|---|---|---|
| `{"step":"stocks"}` | Yahoo Finance ranked lists, one request per market and sector (about 320 in 40 seconds) | About 4,600 listed companies in 29 countries into `world_stocks`: price, size, valuation, results date. One row per company and market; `home` marks the one that counts in worldwide lists. A market that is trading keeps its rows, so a stored day is always a whole one. A list that fails, comes back at under half its size or has no exchange rate leaves its market alone, and that run adds and drops no company | 03:10, 15:30 and 22:30 IST daily |
| `{}` (companies) | Yahoo Finance fundamentals and dividend events | Yearly and interim accounts, valuation, dividends, splits, industry, ownership, insider dealing, filings. 24 companies a call: hand-picked ones at most every three days, the rest every 14. If nobody answers, the batch stays due and the loop stops | 01:20 IST daily |
| `{"step":"prices"}` | Yahoo Finance daily and monthly closes | Returns over one month to ten years, calendar years, risk, and the same in rupees. Rows of items in neither the catalog nor `world_stocks` are deleted, but never more than a tenth of the table at once | 03:40 IST daily, before the rebuild |
| `{"step":"history"}` | Yahoo Finance daily and monthly closes | The same returns for the other listed companies, a week's turn of them at a time | 03:50 IST daily |
| `{"step":"funds"}` | Yahoo Finance fund profile and holdings | Cost, size, yield, ten largest holdings and sectors of the 60-odd exchange-traded funds in the catalog, in `world_instruments.extra.fund`. Holdings are kept only where Yahoo sees 90% of the fund (it sees 27% of EPI, which owns its shares through Mauritius). Its maturity and duration for bond funds are wrong and not read. Answers the deployed function only: Node gets 429 | 01:05 IST daily |
| `{"step":"reports"}` | CFTC Commitments of Traders, EIA weekly gas storage (both US government, public domain); alternative.me Fear & Greed (credit beside the data); OECD ten-year and overnight rates (CC BY 4.0, credited) into `macro_monthly`, source `oecd`; BIS central bank policy rates (free use with the BIS named as source; one zip) into the same table, source `bis`, where India's newest days come late, so pages take India from `rbi_policy_rates`; US Treasury debt, interest bill, average rate (Fiscal Data) and foreign holders of its bonds (TIC table 5), free for any use, into the same table, source `ustreasury`; IMF PortWatch ships a day by sea route, weekly averages, source `portwatch`, **off** until the IMF agrees (below) | Each source on its own, so one being down does not cost the others | 09:50 IST daily |
| `{"step":"monthly"}` | OECD data service: consumer prices (two datasets), unemployment, composite leading indicator, house price indexes (CC BY 4.0, credited beside the figures) | Ten years into `macro_monthly` as `OECDCPI:`, `OECDUNE:`, `OECDCLI:`, `OECDHPI:` and `OECDRHP:` plus the country code. National inflation, not the harmonised one. A country's inflation comes from whichever dataset runs later. India gets the leading indicator and house prices only: its inflation and jobs stay MoSPI's. Series over six months behind (nine for house prices) are not shown | Mon, Wed, Fri 10:05 IST |
| `{"step":"producers"}` | JODI Oil World Database (yearly CSV files), TreasuryDirect auction service, USDA FAS PSD (`USDA_PSD_API_KEY`, free from api.data.gov); DTCC public price dissemination (CFTC foreign exchange file), Deribit public book summaries | Rows of `market_reports`: `oil-by-country` (asked weekly; Russia, Iran, Iraq, the UAE and Qatar send no crude figures, and India's stop at March 2026), `us-auctions` (two requests a day), `crops-by-country` (67 requests, weekly), `rupee-offshore` (new deals only, dates with 25 or more, one history point a day kept), `crypto-derivatives:BTC` and `:ETH`. No reuse terms found or readable for JODI, DTCC and Deribit. Nasdaq's calendars were left out: its `robots.txt` disallows everything and it answers browsers only; `sync-sec` reads new listings from the SEC instead. NYSE's calendar opens, but its terms bar robots and commercial use; used on the owner's decision of 30 Dec 2026. Without the USDA key the crops are skipped and their section stays hidden; add a freshness line for them once the key is set | Daily 10:40 IST |
| `{"step":"supply"}` | US EIA Short-Term Energy Outlook bulk file and USDA world crop report (both US government, public domain); mempool.space for the Bitcoin network; RBI Weekly Statistical Supplement and Agmarknet's open price table (both allow reuse with credit); Taiwan's Securities and Futures Bureau for listed companies' monthly sales (Open Government Data License 1.0, credit required) | Whole reports into `market_reports`, one row per key; reserves into `macro_monthly`, source `rbi-wss`; prices into `mandi_prices`. Oil and crops are asked at most every three days, reserves only when a week is due, and their first 104 weeks come 30 a run | 10:20 IST daily |

TreasuryDirect: `robots.txt` shuts out crawlers, but its [terms for web APIs](https://www.treasurydirect.gov/legal-information/developers/web-api-terms/) (read 30 Dec 2026) let anyone use the Fiscal Service's APIs to "display, analyze, retrieve" its data in a service. They ask that the source be named without implying endorsement, that changed figures not be passed off as its own, and that limits not be got round: ask under our own name, never through a disguised browser.

**The pages beside each asset class (28 Dec 2026).** `ASSET_TABS` in `_shared/market-catalog.ts` lists them: oil supply, crops, mining and futures positions; cross rates, real value and positions; world yields and US debt; the Bitcoin network and who holds crypto. `/global-markets/economy` and `/global-markets/investors` stand beside them, `/economy/reserves` and `/commodities/mandi-prices` in the Indian sections. Mining is the one with no sync: `src/data/world-mining.json` comes from the US Geological Survey's yearly data release, so each February download the new one and run `node scripts/build-world-mining.mjs`.

Taiwan's monthly sales (29 Dec 2026) come as two CSV files, one for each exchange, with only the newest month in them, so `monthly-sales:<symbol>` adds each new month to those it holds, 24 at most. `taiwan-sales`, the list on the Taiwan page, moves to a new month once nine companies in ten have reported it. Amounts are in thousands and years count from 1911 (`_shared/taiwan-sales.ts`).

Traps of these sources. The EIA's server refuses a browser's name and accepts a plain request; the RBI's is the other way round and wants a named one. Only months the EIA marks as past are kept, because the rest of its file is a forecast. Agmarknet's open table shows three days of about 24 crops; its detailed reports sit behind a CAPTCHA and are not touched. Yahoo leaves out of a futures contract's monthly history every month that begins on a Sunday, so `sync-world` fills those from the daily closes (`fillMonths`).

The crop report is read as XML (`/oce/commodity/wasde/wasdeMMYY.xml`), which the USDA serves to any program; the
CSV of the same report answers programs with 403.

Looked at on 28 Dec 2026 and left out: the National Power Portal, the GST portal, DGCA, the Joint Plant Committee, the Controller General of Accounts, the Indian Bureau of Mines and Tradestat give no clear permission to reuse their figures; BIS, the USDA's PSD database, the EIA's weekly files and the Indian Ports Association refuse or do not answer a server.

**Ships through the sea routes (IMF PortWatch).** Built and switched off. The IMF's terms allow quoting its data with credit, but ask a business to write to copyright@imf.org before reusing it. Once it agrees, put `SHIPPING_FEED=on` in `functions.env`; the next `reports` run fills the table and the section appears on `/global-markets/commodities`. It is asked once a week, and again the next day if it refuses: its server shares one quota among all users and often answers "too many requests". PortWatch says updates will pause from early 2027 while it changes its ship-tracking supplier, so the section always names the week it shows.

Order matters on a new database: `stocks`, `prices`, `funds`, then companies (their valuation needs a stored price), then `reports`. The sitemap and prerender scripts stop if `world_instruments` or `world_stocks` is empty.

Traps. The OECD server answers 500 to Deno's default `Accept-Language: *`. EIA's JSON starts with a byte-order mark. A country can stop reporting to the OECD without notice (Indonesia, December 2024): `currentRate` leaves out anything six months behind the newest. London, Johannesburg and Tel Aviv quote in hundredths (`MAJOR_UNIT`). The value of an insider's dealing is in dollars for US companies and in no stated currency elsewhere, so only US pages show it.

Left out: World Bank commodity prices (licence of the `CM.MKT` series not confirmed).

### Companies at the SEC (28 Dec 2026, foreign companies since 29 Dec)

`sync-sec` fills `sec_companies`, one row per company, for "The long record" (US only), "Where the sales come from", "More from its yearly report" and "Reports to the regulator" on its page. The SEC's data is public domain. It asks automated readers to give a contact address and to stay under ten requests a second: `SEC_USER_AGENT` in `functions.env` holds "Name address" (never in this repository), and the function makes about five. Without it the function answers 503.

| Step | Source | Notes | Schedule |
|---|---|---|---|
| `{}` (filings) | `data.sec.gov/submissions/CIK….json` | The newest 30 reports and announcements and ten yearly reports. At most eight of the short notices foreign companies file almost daily (6-K). 160 companies a call, each at most once in six days | 01:10 IST daily, two calls |
| `{"step":"accounts"}` | `data.sec.gov/api/xbrl/frames/…` | One concept for one year for every company in one answer: about 340 requests for revenue, profit, operating cash, research, dividends and buybacks since 2008. No figure per share: old filings are never restated for a split | Sundays 00:40 IST |
| `{"step":"sales"}` | `…_htm.xml` and `MetaLinks.json` beside each company's newest yearly report | Sales by product, segment and region (`sales`); work contracted and not yet done, customers above a tenth of sales, research, own shares bought, debt due by year and the tax rate (`facts`, `_shared/sec-facts.ts`). Read once per report. 60 reports a call: files run to 40 MB and a function has ten seconds of processor time | 01:30 IST daily, two calls |
| `{"step":"holders"}` | `frames` for the four crypto fair-value concepts; form 13F of the 18 investors in `_shared/investors.ts` | Into `market_reports`: `crypto-holders` and `investor:<slug>`, each investor's newest form against the one before it. A form already held is not read again | 01:45 IST daily |
| `{"step":"funds"}` | `files/company_tickers_mf.json`, each filer's list on `data.sec.gov/submissions`, and form N-PORT (`primary_doc.xml`) | What each US-listed fund holds by country, currency and kind of borrower, when its bonds are repaid, and the money in and out in each of three months, into `market_reports` as `fund:<symbol>` | Saturdays 02:00 IST, three calls |
| `{"step":"insiders"}` | The quarterly archives linked from `data-research/sec-markets-data/insider-transactions-data-sets`, then `Archives/edgar/daily-index/…/form.YYYYMMDD.idx` and each form 4 it lists for our companies | Into `sec_insider_trades`. One archive a call until a year is held, then the days since, 500 forms a call. `insider-forms-read` in `market_reports` holds how far it has read; the page prints that day | 09:30 IST Tue-Sat, two calls |
| `{"step":"pay"}` | `…_htm.xml` beside each company's newest DEF 14A | The "pay versus performance" table, five years (`pay`). Papers without it leave the last one standing. 200 a call | 09:45 IST daily |
| `{"step":"stakes"}` | `primary_doc.xml` of each SCHEDULE 13D and 13G in the company's list (`stake_forms`, written by the filings step) | Each form is read once (`stakes_read`); `stakes` holds each holder's newest at 5% or more | 09:50 IST daily, two calls |
| `{"step":"listings"}` | The daily lists of forms, then the first 200,000 characters of each new prospectus | Into `market_reports` as `us-listings`, three months of them. A new listing is a final prospectus (424B4, 424B1 or 253G2) with an exchange certificate (CERT) from 7 days after it to 21 days before it. It found 10 of the 11 companies Nasdaq showed for Nov-Dec 2026; the one missed, a savings bank turned company, had filed no prospectus since September. 424B3 is left out: resales, funds and notes use it. `us-listing-forms` holds the forms already read | 09:55 IST Tue-Sat |

**Insiders, pay and large holders (30 Dec 2026).** Parsers: `_shared/sec-insiders.ts`, `sec-pay.ts`, `sec-stakes.ts`. Traps, all handled:

- Insiders mistype prices: one form gave $40 million a share. A price more than five times away from both the share price and the median of the company's other forms is dropped; the deal stays. Corrected forms (4/A) are left out, or a deal would count twice.
- Pay is not taken from the `frames` service: Apple and Amazon are missing there but have the table in their papers. Papers tag a zero for every earlier chief; Microsoft and Alphabet give no name; Intel's 2026 papers have no tagged data; the "$100 in the shares" figure may be dated from the first year.
- A company's list also holds the forms it files on others (BlackRock, JPMorgan, NVIDIA), told apart by `issuerCik`. For large asset managers those fill the forty kept, so they show no holders of their own.
- Tagged 13D and 13G forms began in December 2024. A holder whose newest form is older is missing, and the page says so.

**Fund reports.** A filer can run hundreds of funds and its list does not say which report is whose, so the first lines of each new report are read for its series number. `fund-reports-read` in `market_reports` holds how far each filer has been read; a call looks at 400 at most. The first fill looks back 130 days, about 1,300 reports, and needs four calls. The SEC's search pages would answer in one request but its `robots.txt` closes `/cgi-bin`. It ignores a request for part of a file, so the download is broken off. On 29 Dec 2026 45 of the 46 funds asked for had a report (the oil fund files none; gold and crypto trusts file none either). `mon1Flow` is the earliest of the three months, checked against prices. The country is where a company is registered: many Chinese ones are in the Cayman Islands.

A 13F names companies as the filer types them, without tickers. `tickersByName` matches a name only when it is exact or is cut off at the end, so an uncertain one stays without a link. Some filers still report in thousands of dollars though the form changed in 2023: a form whose median price a share comes out under $1 is multiplied by a thousand. Options are counted, never added to the total.

A split is shown only when it adds up (`_shared/sec-sales.ts`). A report tags the same sales many ways, subtotals included, so the parts kept must make the reported total to the rounding of each figure, and every part left out must itself be a subtotal of parts kept. Parts that together come within 2% of the total are kept with the difference on its own line, "Not split by the company" (head office, currency hedges). In a sample of 140 yearly reports on 28 Dec 2026, 124 had a split that passed; the rest are mostly banks and insurers. The first fill needs about 17 calls.

**Foreign companies.** About 235 of the 3,700 companies listed outside the US also file a yearly report with the SEC (20-F, 40-F or 10-K), tagged like a US one. `_shared/sec-foreign.ts` finds them by name on the SEC's list, since a home ticker is not on it, and the match counts only when the filings confirm it: a yearly report within 1.6 years, and for a 10-K, which US namesakes file too, a home in that market. Two filers with one name, bank certificates ("/ADR") and a "Group" or "Holding" the filer's name lacks are refused: Ferrari Group, a parcel firm, is not Ferrari N.V. Four companies whose names differ are listed by hand (`KNOWN`). Reports under international rules use `ifrs-full` tags, which both readers know. In a trial of 15 reports on 29 Dec 2026, 13 gave a sales split and all 15 gave facts; AstraZeneca and HSBC tag their split in ways that do not add up. Some reports add one year in US dollars for convenience: the currency most figures are in counts. A single share for several buyers ("Four customers") is listed but never called the largest customer.

A customer's share is taken only when the report tags it as a share of sales for the whole company: NVIDIA's are shares of unpaid bills, and Boeing files the US government's as a risk of its own kind. Two different figures for one date and tag leave that fact out.

A long series is checked against the four years held from Yahoo and left out when most of the shared years differ by over 5%. On 28 Dec 2026, 814 of 1,000 companies had a record of three years or more; most of the others are foreign companies that file under other accounting rules. Traps, all handled in `_shared/sec-accounts.ts`: revenue moved to another concept in 2018; "Revenues" alone in an old filing can be one small line of the sales; some companies also file the twelve months to each quarter; a new holding company starts a new number (`EARLIER`: ExxonMobil, Alphabet, Disney, Medtronic, Bunge).

## Before the results (27 Dec 2026)

Figures a regulator or industry body publishes about a listed company ahead of its quarterly results, on `/before-results` and in a section of each covered stock page. Stored in `company_indicators`, one row per company and metric (`*` is the whole industry), as monthly points with the figure a year earlier. Parsers: `_shared/company-indicators.ts` (tests: `src/test/company-indicators.test.ts`); wording, sectors and the quarter sums: `src/lib/early-numbers.ts`.

| Metrics | Source | Fetched by | Out |
|---|---|---|---|
| `life_premium`, `life_policies` | Life Insurance Council, new business performance (form post per month) | `scripts/host-company-indicators.mts` through `jobs/host-monthly.sh`, 20:40 IST daily | second week of the next month |
| `general_premium`, `general_motor`, `general_health` | General Insurance Council, segment-wise xlsx | same script | the following month; year-to-date totals, so a month is this total less the last |
| `cards`, `card_spend` | RBI, ATM and card statistics (reuse allowed with acknowledgement) | same script | about two months later |
| `aum` | AMFI, quarterly average assets by fund house | `blocked-sources-sync.yml` (AMFI does not answer the server) | first days of the next quarter |
| `vehicles_car`, `vehicles_two`, `vehicles_cv`, `vehicles_three`, `vehicles_tractor` | FADA (vehicle dealers), monthly release, a PDF read with `pdftotext -layout` | `blocked-sources-sync.yml`, first 15 days of a month (FADA does not answer the server) | first week of the next month |

`--backfill` loads 32 months, `--dry` prints what was found without sending it. AMFI answers 429 when asked faster than about once in three seconds.

The view `company_updates` lists companies' own business updates from `bse_announcements` (sales, output, loans and deposits). Its condition is repeated word for word in a partial index; change both together.

FADA's tables: a group stands above its companies, sometimes under the same name, so only a maker's first row counts; long names wrap onto the line above their numbers; Mahindra's tractors are two divisions; "Eicher Tractors" is not Eicher Motors. A table is dropped when a printed share disagrees with its count. The list page keeps the last 15 releases only.

Traps. The life council's form fails with a 500 unless it is sent the page's own "nothing chosen" value. The general council's October 2026 sheet is titled September, so the month comes from the file's address and the title only has to be in the same financial year. SBI Card is the RBI row "State Bank of India". Tickers in both lists (`company-indicators.ts` and `early-numbers.ts`) have to follow a rename by hand: ICICI Prudential Life became ICICILIFE in October 2026. Card spending is in thousands of rupees, AMFI's assets in lakh.

Deliberately no estimate of profit or sales: SEBI's research analyst rules cover opinion about a company's earnings, and this site only shows data. Left out: TRAI, PPAC and the VAHAN vehicle dashboard (all three ask for permission by email before reuse), NPCI's UPI figures by app and bank (its robots.txt shuts out every crawler it does not name), NSE's active clients by broker (no public monthly file), and IRDAI (it refuses the server; the two insurance councils carry the same figures).
