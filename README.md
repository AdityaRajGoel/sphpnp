<div align="center">

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="src/assets/brand/wordmark-inverse.svg">
  <img src="src/assets/brand/wordmark.svg" alt="Rajat Finance" height="56">
</picture>

**Free, login-free Indian stock research. Data and education, never tips.**

[English](README.md) | [हिन्दी](README.hi.md)

[**Live site**](https://www.sphpnp.com) &nbsp;·&nbsp;
[Report a bug](https://github.com/AdityaRajGoel/sphpnp/issues/new?template=bug_report.yml) &nbsp;·&nbsp;
[Report a wrong number](https://github.com/AdityaRajGoel/sphpnp/issues/new?template=data_error.yml) &nbsp;·&nbsp;
[Request a feature](https://github.com/AdityaRajGoel/sphpnp/issues/new?template=feature_request.yml) &nbsp;·&nbsp;
[Contributing](CONTRIBUTING.md)

[![CI](https://github.com/AdityaRajGoel/sphpnp/actions/workflows/ci.yml/badge.svg)](https://github.com/AdityaRajGoel/sphpnp/actions/workflows/ci.yml)
[![License: AGPL v3](https://img.shields.io/badge/license-AGPL--3.0-blue.svg)](LICENSE)
[![Live site](https://img.shields.io/badge/live-www.sphpnp.com-0b5fff.svg)](https://www.sphpnp.com)
[![PRs welcome](https://img.shields.io/badge/PRs-welcome-brightgreen.svg)](CONTRIBUTING.md)
[![Stars](https://img.shields.io/github/stars/AdityaRajGoel/sphpnp?style=flat&logo=github)](https://github.com/AdityaRajGoel/sphpnp/stargazers)

<img src="docs/images/readme/demo.webp" alt="A short tour of www.sphpnp.com: home page, a stock page and the screener" width="900">

</div>

<br>

<table>
  <tr>
    <td width="25%" valign="top"><img src="docs/images/readme/icon-free.svg" width="28" alt=""><br><b>Free, no login</b><br>No sign-up and no paywall. Open a page and read.</td>
    <td width="25%" valign="top"><img src="docs/images/readme/icon-sources.svg" width="28" alt=""><br><b>Official sources</b><br>Data from NSE, BSE, MCX, RBI, MoSPI, SEBI, AMFI and companies' own filings.</td>
    <td width="25%" valign="top"><img src="docs/images/readme/icon-pages.svg" width="28" alt=""><br><b>9,300+ prerendered pages</b><br>Real HTML on first load, readable by people and crawlers alike.</td>
    <td width="25%" valign="top"><img src="docs/images/readme/icon-open.svg" width="28" alt=""><br><b>Open source</b><br>AGPL code, CC BY 4.0 docs. Fork it and run it, as long as your version stays open too.</td>
  </tr>
</table>

<p align="center">
  <a href="#about">About</a> ·
  <a href="#features">Features</a> ·
  <a href="#architecture">Architecture</a> ·
  <a href="#data-pipeline">Data pipeline</a> ·
  <a href="#ai-assistant">AI assistant</a> ·
  <a href="#deploy-and-release">Release flow</a> ·
  <a href="#tech-stack">Tech stack</a> ·
  <a href="#getting-started">Getting started</a> ·
  <a href="#contributing">Contributing</a> ·
  <a href="#regulatory-and-compliance">Compliance</a>
</p>

## About

[www.sphpnp.com](https://www.sphpnp.com) is **Rajat Finance**, a free market-research site for Indian
investors. It covers NSE and BSE stocks, IPOs, mutual funds, ETFs, bonds, NPS, REITs and InvITs, F&O,
currency and commodity derivatives, FII/DII flows, bulk and block deals, the Indian economy and markets
abroad. Every number is shown with a plain-language note on what it means.

Rajat Finance is an Authorised Person (AP) of **Shri Parasram Holdings Pvt. Ltd.**, a SEBI-registered
stockbroker (details under [Regulatory and compliance](#regulatory-and-compliance)).

> **Not advice.** Rajat Finance is not a SEBI-registered Research Analyst or Investment Adviser. The
> site shows data and education only: no buy or sell calls, no ratings, no price targets. The AI
> assistant answers from the site's own data and is not investment advice either.

This repository holds the whole stack: the React app, the Deno edge functions, the database
migrations, and the scripts and cron jobs that run the single server behind it.

## Features

Each screenshot below is the live site, with numbered markers on the parts described under it. Every
page shows data and plain-language notes only: no buy or sell calls, ratings or price targets.

### Stock pages

<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="docs/images/readme/feature-stock-page-dark.webp">
    <img src="docs/images/readme/feature-stock-page-light.webp" alt="Stock page for Reliance Industries with four numbered markers: price, market cap and P/E, section tabs, and the price range bars" width="800">
  </picture>
</p>

One page per NSE stock, built to be read top to bottom. Each figure has a short note on what it measures.

**What you'll find**

1. **Price and change.** The latest price and the move today, with the time it was taken.
2. **Market cap and P/E.** Company size and price relative to earnings, each with a plain-words definition.
3. **Section tabs.** Jump to price history, peer comparison, news and filings, key metrics, derived metrics and key ratios.
4. **Range bars.** Where today's price sits between the day's low and high and between the 52-week low and high.

**Further down the page**, from the company's own filings:

| Section | What it holds |
|---|---|
| What it does | Its products and lines of business by share of turnover, and what it spends on research |
| Customers and suppliers | Named customers and suppliers from announced orders, how it sells and buys, and whether any one customer brings a tenth of sales |
| Where it does business | Exports, sales by region, foreign exchange earned and spent, plants and offices |
| Orders and deals | Orders won, companies bought and sold, joint ventures, new plants and licences, as announced. All companies together: [orders and deals](https://www.sphpnp.com/orders-and-deals) |
| Board and group | Directors with their committees and other boards, promoter holding, related-party deals and subsidiaries. Every director has a page: [directors](https://www.sphpnp.com/directors) |

**Data from:** Yahoo Finance (quotes and history), NSE and BSE filings and announcements, annual reports filed with BSE, screener.in company pages (statements and shareholding), Google News RSS (headlines).

[Open it live: /stock/RELIANCE →](https://www.sphpnp.com/stock/RELIANCE)

### Screener

<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="docs/images/readme/feature-screener-dark.webp">
    <img src="docs/images/readme/feature-screener-light.webp" alt="Stock screener with four numbered markers: filters, more filters, the 52-week range column and the column view tabs" width="800">
  </picture>
</p>

Scan the NSE universe on more than sixty metrics, or type your own query. Results download as CSV.

**What you'll find**

1. **Filters.** Narrow by sector, P/E, market cap, index and today's move.
2. **More filters.** Baskets, ready-made scanners and custom rules.
3. **52-week range bar.** Each stock's position between its 52-week low and high, next to volume and delivery %.
4. **Column views.** Switch between list, fundamentals, technicals, risk, scores, custom columns, heatmap and chart.

**Data from:** Yahoo Finance (prices, 52-week range), NSE bhavcopy (volume, delivery %), fundamentals derived from company filings and screener.in.

[Open it live: /screener →](https://www.sphpnp.com/screener)

### IPO Central

<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="docs/images/readme/feature-ipo-dark.webp">
    <img src="docs/images/readme/feature-ipo-light.webp" alt="IPO page with four numbered markers: market summary cards, closing soon and subscription lists, calendar filters, and an issue card" width="800">
  </picture>
</p>

Mainboard and SME issues in one calendar: dates, price bands, subscription and issue details. No grey market premium is published, following SEBI's advisory of 16 December 2026.

**What you'll find**

1. **Market summary.** Issues open now, average subscription, average listing gain and money raised.
2. **Closing soon and subscription.** Issues about to close, subscription multiples so far, and past listing gains.
3. **Calendar filters.** Open, upcoming, closed and listed issues, by board and listing date.
4. **Issue cards.** Price band, lot size, minimum investment and dates.

Each issue has a page of its own with what its prospectus says about the company: board, auditors, court cases, what the money is for, listed peers, its largest customers and suppliers, and its staff.

**Data from:** InvestorGain and Chittorgarh (catalogue, subscription), SEBI filings (DRHP and RHP pipeline), prospectuses published by NSE and BSE, Google News RSS.

[Open it live: /ipo →](https://www.sphpnp.com/ipo)

### Funds, bonds and other products

Lists to search and compare, and a page for each fund, ETF, NPS scheme and trust.

| Product | What you'll find |
|---|---|
| [Mutual funds](https://www.sphpnp.com/mutual-funds) | Returns over one month to five years, NAV history, the category it belongs to and how it compares there |
| [ETFs](https://www.sphpnp.com/etfs) | Price against NAV with the premium or discount, other funds on the same index, trading volume, returns |
| [Bonds](https://www.sphpnp.com/bonds) | Government securities, treasury bills, state loans, listed company bonds and sovereign gold bonds, with yields worked out from traded prices |
| [NPS](https://www.sphpnp.com/nps) | Every scheme by pension fund and asset class, with returns |
| [REITs and InvITs](https://www.sphpnp.com/reits) | Unit price, returns, and every payout with what it was made of |

**Data from:** AMFI (NAVs), NSE (ETF, bond and trust trading), NPS Trust, RBI.

### Global markets

[Global markets](https://www.sphpnp.com/global-markets) is a section of its own: companies, indices and sectors abroad, US-listed ETFs, currencies, commodities, bonds, crypto and each country's economy, with a screener, comparisons and results. Figures are shown in the local currency and, where it helps, in rupees. Companies that report to the US regulator, American and foreign, also show where their sales come from, large customers, research and debt; US-listed ETFs show what they hold by country and currency; Taiwanese companies show their sales month by month.

**Data from:** Yahoo Finance, SEC EDGAR (company accounts and yearly reports, ETF holdings reports, large investors' holdings), US Treasury, EIA, USDA, CFTC, BIS, the World Bank, and the Securities and Futures Bureau of Taiwan (monthly sales, [Open Government Data License](https://data.gov.tw/license)).

### Derivatives

<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="docs/images/readme/feature-derivatives-dark.webp">
    <img src="docs/images/readme/feature-derivatives-light.webp" alt="F&O dashboard with four numbered markers: index and expiry picker, put-call ratio and max pain, open interest totals, and the options chain" width="800">
  </picture>
</p>

An options chain with the numbers traders usually look for, each defined in plain words. Currency futures and options, India VIX, delivery data and a 52-week tracker sit alongside.

**What you'll find**

1. **Index and expiry.** Choose the index and expiry date; the spot price sits beside them.
2. **Put-call ratio and max pain.** Two summary figures, each with its definition.
3. **Open interest totals.** Total call and total put open interest.
4. **Options chain.** Calls and puts by strike: open interest, change, last price and implied volatility.

**Data from:** NSE (option chain, currency derivatives bhavcopy, delivery data, 52-week highs and lows).

[Open it live: /fno →](https://www.sphpnp.com/fno)

### Bulk and block deals

<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="docs/images/readme/feature-bulk-block-deals-dark.webp">
    <img src="docs/images/readme/feature-bulk-block-deals-light.webp" alt="Bulk and block deals by investor, with four numbered markers: period and search, investor names, deal and stock counts, and traded and net values" width="800">
  </picture>
</p>

Large trades disclosed to NSE each day, and a page for each investor. FII and DII flows sit alongside.

**What you'll find**

1. **Period and search.** 30 days, 90 days or all time, or search an investor by name.
2. **Investors.** Funds, firms and individuals ranked by value traded.
3. **Deals and stocks.** How many deals, across how many stocks.
4. **Traded and net value.** Rupees crore traded and the net bought or sold, with the date of the last deal.

**Data from:** NSE daily bulk and block deal disclosures; FII/DII cash-market flows from NSE and FPI flows from NSDL.

[Open it live: /bulk-block-deals/investors →](https://www.sphpnp.com/bulk-block-deals/investors)

### Economy

<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="docs/images/readme/feature-economy-dark.webp">
    <img src="docs/images/readme/feature-economy-light.webp" alt="Economy page with four numbered markers: retail inflation, wholesale inflation, industrial output, and a chart source line" width="800">
  </picture>
</p>

India's published economic numbers in one place, with a plain note on how to read each chart.

**What you'll find**

1. **Retail inflation (CPI).** Year-on-year change over the last three years.
2. **Wholesale inflation (WPI).** The same window for wholesale prices.
3. **Industrial output (IIP).** Year-on-year growth in industrial production.
4. **Source line.** Every chart names its source and the date it is current to.

**Data from:** MoSPI (CPI, WPI, IIP), RBI (policy rates, regulatory updates), World Bank (annual GDP and inflation), NSDL (FPI flows), FBIL.

[Open it live: /economy →](https://www.sphpnp.com/economy)

### Ask AI

<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="docs/images/readme/feature-ask-ai-dark.webp">
    <img src="docs/images/readme/feature-ask-ai-light.webp" alt="Ask AI panel open on a stock page, with four numbered markers: panel header, disclaimer, suggested questions, and the question box" width="800">
  </picture>
</p>

A research assistant on every page. It answers from the site's own data, can add recent news headlines, and falls back across several model providers. See [AI assistant](#ai-assistant).

**What you'll find**

1. **Panel.** Opens over any page, with an English and Hindi switch.
2. **Notice.** It answers from the site's data and general knowledge; it is information, not investment advice.
3. **Suggested questions.** Starters that depend on the page you are on.
4. **Question box.** Ask in your own words; the Web setting controls whether news headlines are added.

Name a company, fund, bond, ETF, index or commodity and it reads the stored figures on it before it answers, with their dates. The links under an answer come from that lookup, not from the model.

**Data from:** The site's own database, Google News RSS headlines, and model providers (see [AI assistant](#ai-assistant)).

[Open it live: a stock page, then the Ask AI button →](https://www.sphpnp.com/stock/RELIANCE)

### Also on the site

One search box covers everything with a name: companies in India and abroad, funds, ETFs, bonds, indices, commodities, currencies, IPOs, unlisted companies, directors, tools and guides. Open it with Ctrl or Cmd and K, or with `/`.

| Area | Pages |
|---|---|
| Markets | [Market pulse](https://www.sphpnp.com/market-pulse) · [FII and DII data](https://www.sphpnp.com/fii-dii-data) · [GIFT Nifty](https://www.sphpnp.com/markets/gift-nifty) · [Commodities](https://www.sphpnp.com/commodities) · [Currency derivatives](https://www.sphpnp.com/markets/currency) · [Delivery data](https://www.sphpnp.com/markets/delivery) · [52-week tracker](https://www.sphpnp.com/52-week-tracker) · [Holiday calendar](https://www.sphpnp.com/holidays) |
| Research tools | [Compare stocks](https://www.sphpnp.com/compare) · [Results calendar](https://www.sphpnp.com/results-calendar) · [Before the results](https://www.sphpnp.com/before-results) · [Surveillance lists](https://www.sphpnp.com/surveillance) · [Regulatory updates](https://www.sphpnp.com/regulatory-updates) · [IPO pipeline](https://www.sphpnp.com/ipo-pipeline) · [Economy rates](https://www.sphpnp.com/economy/rates) · [Economic calendar](https://www.sphpnp.com/economy/calendar) · sector and index pages |
| Learn | [Learning centre](https://www.sphpnp.com/learn) · [Glossary](https://www.sphpnp.com/learn/glossary) · [Investor corner](https://www.sphpnp.com/investor-corner) |
| Calculators | [All calculators](https://www.sphpnp.com/calculators) · [SIP](https://www.sphpnp.com/sip-calculator) · [Lumpsum](https://www.sphpnp.com/lumpsum-calculator) · [SWP](https://www.sphpnp.com/swp-calculator) · [CAGR](https://www.sphpnp.com/cagr-calculator) · [XIRR](https://www.sphpnp.com/xirr-calculator) · [Capital gains tax](https://www.sphpnp.com/capital-gains-tax-calculator) · [Income tax](https://www.sphpnp.com/income-tax-calculator) · [Brokerage](https://www.sphpnp.com/brokerage-calculator) · [Margin](https://www.sphpnp.com/margin-calculator) |
| Your lists | [Watchlist](https://www.sphpnp.com/watchlist) · [Portfolio](https://www.sphpnp.com/portfolio) |

The site also installs as a PWA and has Hindi translations.

### On a phone

<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="docs/images/readme/feature-phones-dark.webp">
    <img src="docs/images/readme/feature-phones-light.webp" alt="Four phone screens: the home page, a stock page, the screener filters, and bulk and block deals" width="800">
  </picture>
</p>

The same pages in a single-column layout, shown here at 390 by 844 pixels.

## Architecture

One VPS runs everything. Sources are fetched on a schedule, written to Postgres, and read by the
browser through PostgREST. Pages are prerendered, so crawlers and first paint get real HTML.

<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="docs/images/readme/diagram-architecture-dark.webp">
    <img src="docs/images/readme/diagram-architecture-light.webp" alt="Architecture diagram. Public sources feed Deno edge functions, Node host scripts and GitHub Actions. These write to Postgres with TimescaleDB, which PostgREST serves to the React app. nginx serves prerendered pages to the visitor. Side lanes show the AI assistant and the admin tools behind two-factor sign-in." width="900">
  </picture>
</p>

Why two kinds of fetcher: some sources (BSE, MCX, parts of NSE) refuse requests from Deno's network
stack. Those are fetched by Node scripts on the host (`scripts/host-*.mts`, run by the shell wrappers
in `infra/vps/jobs/`) and posted into the same tables. PDFs (IPO prospectuses and annual reports) are
read on GitHub Actions, which has the PDF tools the server goes without ([Poppler](https://poppler.freedesktop.org)
and [PyMuPDF](https://github.com/pymupdf/PyMuPDF)); a figure is stored only when two
readings agree or the rows add up to their printed total. See [docs/data-sources.md](docs/data-sources.md)
and [docs/data-feeds.md](docs/data-feeds.md).

**This site uses [MinerU](https://github.com/opendatalab/MinerU)** to read tables of customers and suppliers in
IPO prospectuses that the other readers cannot take apart. It runs on a developer's machine, not on the server.

A stock page loads in two steps: HTML first, data second.

```mermaid
sequenceDiagram
  participant B as Browser
  participant N as nginx
  participant P as PostgREST
  B->>N: GET /stock/RELIANCE
  N-->>B: prerendered HTML (readable at once)
  B->>B: React hydrates
  B->>P: quote, history, metrics (anon key, RLS)
  P-->>B: JSON, cached by TanStack Query
```

## Data pipeline

Syncs run on a cron schedule ([`sphpnp-sync.cron`](infra/vps/jobs/sphpnp-sync.cron)). Market-hours
jobs poll often; end-of-day jobs run after the close. The nightly sequence ends with the site build at
04:30. A separate hourly check watches the data itself, because a sync can report success while its
source has frozen.

<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="docs/images/readme/diagram-nightly-timeline-dark.webp">
    <img src="docs/images/readme/diagram-nightly-timeline-light.webp" alt="A 24-hour timeline in IST. Market-hours polling runs from 09:00 to 15:59, MCX futures every 5 minutes to 23:55, end-of-day syncs from 16:15 to 21:30, and overnight jobs from 00:15 to 02:10. The backup runs at 03:15 and the site build at 04:30. A freshness check runs every hour at minute 55. Below, the night in order: MCX close, free sources, backup, site build, go live, link check." width="900">
  </picture>
</p>

## AI assistant

The assistant lives in [`supabase/functions/ai-stock-analysis`](supabase/functions/ai-stock-analysis).
Providers run in order inside one shared deadline (52 seconds, set in
[`_shared/ai-cascade.ts`](supabase/functions/_shared/ai-cascade.ts)), and each step gets only the time
that is left. That stops slow providers from stacking their timeouts.

<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="docs/images/readme/diagram-ai-assistant-dark.webp">
    <img src="docs/images/readme/diagram-ai-assistant-light.webp" alt="AI assistant flow. A question and the current page, plus site data and optional news headlines, go to a cascade of six providers: Groq, Cerebras, Gemini, OpenRouter, NVIDIA and Bytez, inside one 52 second deadline. The result is an answer with sources, or a clear error if every step fails." width="900">
  </picture>
</p>

Before any model is called, [`_shared/assistant-lookup.ts`](supabase/functions/_shared/assistant-lookup.ts)
works out what the question names and puts the stored figures on it first in the prompt.

Providers without a configured key are skipped. If every step fails, the user gets a clear error, not
a partial guess.

## Deploy and release

<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="docs/images/readme/diagram-release-flow-dark.webp">
    <img src="docs/images/readme/diagram-release-flow-light.webp" alt="Release flow. A pull request passes CI, is reviewed and merged. The code is rsynced to the VPS, built and prerendered, and checked. If checks pass, the current symlink moves to the new release folder; if they fail, the live site is untouched. Rollback points the symlink at an older release." width="900">
  </picture>
</p>

CI does not deploy by itself; the push to the server is a manual `rsync` described in
[`infra/vps/README.md`](infra/vps/README.md). The server keeps the last few releases, so a rollback is
one symlink change.

## Tech stack

<p align="center">
  <img src="https://img.shields.io/badge/React-20232A?style=flat-square&logo=react&logoColor=61DAFB" alt="React">
  <img src="https://img.shields.io/badge/TypeScript-3178C6?style=flat-square&logo=typescript&logoColor=white" alt="TypeScript">
  <img src="https://img.shields.io/badge/Vite-646CFF?style=flat-square&logo=vite&logoColor=white" alt="Vite">
  <img src="https://img.shields.io/badge/Tailwind_CSS-06B6D4?style=flat-square&logo=tailwindcss&logoColor=white" alt="Tailwind CSS">
  <img src="https://img.shields.io/badge/shadcn%2Fui-000000?style=flat-square&logo=shadcnui&logoColor=white" alt="shadcn/ui">
  <img src="https://img.shields.io/badge/Supabase-3FCF8E?style=flat-square&logo=supabase&logoColor=white" alt="Supabase">
  <img src="https://img.shields.io/badge/PostgreSQL-4169E1?style=flat-square&logo=postgresql&logoColor=white" alt="PostgreSQL">
  <img src="https://img.shields.io/badge/Deno-000000?style=flat-square&logo=deno&logoColor=white" alt="Deno">
  <img src="https://img.shields.io/badge/Node.js-5FA04E?style=flat-square&logo=nodedotjs&logoColor=white" alt="Node.js">
  <img src="https://img.shields.io/badge/nginx-009639?style=flat-square&logo=nginx&logoColor=white" alt="nginx">
  <img src="https://img.shields.io/badge/Docker-2496ED?style=flat-square&logo=docker&logoColor=white" alt="Docker">
  <img src="https://img.shields.io/badge/Playwright-2EAD33?style=flat-square&logo=playwright&logoColor=white" alt="Playwright">
  <img src="https://img.shields.io/badge/Vitest-6E9F18?style=flat-square&logo=vitest&logoColor=white" alt="Vitest">
  <img src="https://img.shields.io/badge/GitHub_Actions-2088FF?style=flat-square&logo=githubactions&logoColor=white" alt="GitHub Actions">
</p>

| Layer | What |
|---|---|
| Frontend | Vite, React 18, TypeScript, Tailwind CSS, shadcn/ui, React Router, TanStack Query, Recharts, motion, Zod |
| Rendering | Static prerender at build time (headless Chrome), hydrated on the client, PWA |
| Backend | Self-hosted Supabase: Postgres with TimescaleDB, PostgREST, Storage, and Deno edge functions |
| Server | One Ubuntu VPS, nginx (Brotli, HTTP/2, Let's Encrypt), Docker for Supabase and ops tools |
| Jobs | cron plus `infra/vps/jobs/*.sh`, Node fetchers in `scripts/host-*.mts`, two GitHub workflows for blocked sources |
| Admin | Dashboards and tools behind Authelia two-factor sign-in |
| Quality | Vitest, Playwright, ESLint, TypeScript strict checks, a pre-commit secret scan |

<details>
<summary><b>Repository structure</b></summary>

```
src/
  components/        feature components, ui/ (shadcn), admin/, header/, assistant/
  pages/             routed pages
  hooks/ lib/ i18n/  shared hooks, utilities, language context
  integrations/      Supabase client and generated DB types
  assets/brand/      logo and wordmark
supabase/
  functions/         Deno edge functions (sync-*, fetch-*, ai-stock-analysis, ...)
    _shared/         parsers, provider cascade, paging, helpers shared by functions
  migrations/        SQL schema migrations
infra/vps/
  bootstrap/ supabase/ nginx/   server setup, Supabase config, nginx sites
  jobs/                         sync.sh, build-site.sh, deploy-site.sh, freshness.sh, backup.sh, cron
  tools/ admin/ security/       ops tools, Authelia, admin panel
scripts/             sitemap, prerender, IndexNow, host-*.mts fetchers, brand asset generators
e2e/                 Playwright specs
docs/                data sources, data feeds, design system, runbooks, diagram sources
.github/             CI, issue forms, scheduled workflows
```

</details>

## Getting started

Requires **Node.js 22+**.

```sh
git clone https://github.com/AdityaRajGoel/sphpnp
cd sphpnp
npm install
npm run dev             # http://localhost:8080
```

That is all: pages load real data from the public API, with no account or keys. To use your own
Supabase project instead, copy `.env.example` to `.env` and fill it in.

<details>
<summary><b>Environment variables</b></summary>

Only `VITE_*` variables belong in `.env`. They are **embedded in the client bundle and are public by
design**. The Supabase anon key is safe to expose because every table is protected by Row Level
Security.

```sh
VITE_SUPABASE_URL=https://your-project-id.supabase.co
VITE_SUPABASE_PUBLISHABLE_KEY=your-anon-public-key
VITE_SUPABASE_PROJECT_ID=your-project-id
```

Server-side secrets are **never** stored in this repo or in `.env`. On the VPS they live in
`/opt/supabase/functions.env` (mode 600) and are read through `Deno.env` inside edge functions:

```sh
OPENROUTER_API_KEY=...   # one of the AI providers
GROQ_API_KEY=...         # + _SECOND/_THIRD/_FOURTH for quota rotation
GEMINI_API_KEY=...       # + _SECOND
SYNC_SECRET=...          # guards the scheduled sync functions
UNLISTED_SOURCE_A_NAME=... # + _LIST_URL; UNLISTED_SOURCE_B_* adds _COMPANY_URL
TELEGRAM_BOT_TOKEN=...
TELEGRAM_WEBHOOK_SECRET=...
ADMIN_PASSWORD=...
```

See [`.env.example`](.env.example) for the full annotated list.

</details>

<details>
<summary><b>Scripts</b></summary>

| Command | Purpose |
|---|---|
| `npm run dev` | Dev server with HMR |
| `npm run build` | Production build, then sitemap, prerender and IndexNow submit |
| `npm run preview` | Serve the production build locally |
| `npm test` | Unit tests (Vitest) |
| `npm run test:e2e` | End-to-end tests (Playwright) |
| `npm run lint` | ESLint |
| `npm run analyze` | Build with the bundle-size visualiser |
| `npm run check:secrets` | Scan staged files for credentials |
| `npm run brand:logo`, `brand:og`, `brand:kit` | Regenerate brand assets |

</details>

<details>
<summary><b>Testing and CI</b></summary>

CI ([`ci.yml`](.github/workflows/ci.yml)) runs on every push to `main` and on pull requests:
typecheck, unit tests, production build, ESLint with zero warnings, Playwright smoke tests, and a
Docker image build. The [VPS health](.github/workflows/vps-health.yml) workflow checks the live site,
API, security headers, sitemap and certificates. Most data syncs now run from the VPS cron; the
remaining sync workflows are for manual runs, and
[`blocked-sources-sync.yml`](.github/workflows/blocked-sources-sync.yml) fetches the AMFI SIP page from
GitHub's network.

```sh
npm test                                              # unit
npm run test:e2e                                      # e2e
npx tsc --noEmit -p tsconfig.app.json                 # typecheck
npx eslint . --max-warnings=0                         # lint, as CI runs it
```

</details>

<details>
<summary><b>Hosting</b></summary>

Production runs on a single VPS. Everything needed to rebuild it is in
[`infra/vps`](infra/vps/README.md): bootstrap scripts, the Supabase Docker config, nginx for
`www.sphpnp.com`, `api.sphpnp.com` and `staging.sphpnp.com`, the sync and backup cron jobs, and the
restore steps. Operational notes are in [`docs/runbooks`](docs/runbooks).

For a quick local preview without prerendering:

```sh
docker compose up --build   # http://localhost:8090
```

</details>

<details>
<summary><b>Editing the diagrams</b></summary>

The diagrams above are HTML pages in [`docs/diagrams`](docs/diagrams), styled with the site's design
tokens. After editing one, run `node docs/diagrams/render.mjs [name]` to regenerate the light and dark
WebP files in `docs/images/readme` (needs Google Chrome and the dev dependencies).

</details>

## Security

- Every Postgres table has **Row Level Security** enabled; the anon key grants no privileged access.
- Privileged work happens in edge functions using the service-role key, which the Supabase runtime
  injects and which is never committed.
- Functions running with `verify_jwt = false` (`telegram-webhook`, `sync-*`) authenticate with their own
  shared secrets and **fail closed** if those are unset.
- Admin tools sit behind Authelia with two-factor sign-in.
- No credentials belong in this repository. `.env` is gitignored, and a pre-commit hook
  (`scripts/check-secrets.mjs`) blocks staged credentials.

Found a security issue? Report it privately to
[contact@adityarajgoel.com](mailto:contact@adityarajgoel.com); see [`SECURITY.md`](SECURITY.md).
Please do not open a public issue.

## Contributing

Contributions are welcome: bug fixes, data corrections, new data sources, docs and tests.

- Read [CONTRIBUTING.md](CONTRIBUTING.md) first, and follow the [Code of Conduct](CODE_OF_CONDUCT.md).
- Open an issue with one of the forms: [bug report](.github/ISSUE_TEMPLATE/bug_report.yml),
  [data error](.github/ISSUE_TEMPLATE/data_error.yml) (a wrong or stale number) or
  [feature request](.github/ISSUE_TEMPLATE/feature_request.yml).
- Pull requests use the [PR template](.github/pull_request_template.md). Run typecheck, tests and lint before opening one.
- Keep the compliance rule: no buy or sell calls, ratings or price targets in code, copy or data.

### Contributors

<a href="https://github.com/AdityaRajGoel/sphpnp/graphs/contributors">
  <img src="https://contrib.rocks/image?repo=AdityaRajGoel/sphpnp" alt="Contributors to Rajat Finance">
</a>

### Star history

<a href="https://star-history.com/#AdityaRajGoel/sphpnp&Date">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="https://api.star-history.com/svg?repos=AdityaRajGoel/sphpnp&type=Date&theme=dark">
    <img src="https://api.star-history.com/svg?repos=AdityaRajGoel/sphpnp&type=Date" alt="Star history chart" width="600">
  </picture>
</a>

## License

- **Code:** [GNU Affero General Public License v3.0 or later](LICENSE). You may use, change and run
  this code, including commercially, but if you run a modified version as a website or service, you
  must publish its complete source under the same licence and offer it to your users. Files adapted
  from shadcn/ui and Animate UI in `src/components/ui/` keep their original MIT notice.
- **Documentation:** [CC BY 4.0](LICENSE-docs.md).
- **Not covered:** brand assets, names and logos, regulatory identifiers, and third-party market data
  are excluded. See [NOTICE.md](NOTICE.md) for the full list.
- **Per file:** [`REUSE.toml`](REUSE.toml) records the licence of every path in the
  [REUSE](https://reuse.software) format, with full texts in [`LICENSES/`](LICENSES).
- **Dependencies:** [`THIRD_PARTY_LICENSES.md`](THIRD_PARTY_LICENSES.md) lists every package that ships
  in the site (MIT, ISC, Apache-2.0, BSD, and the SIL Open Font License for IBM Plex). The site serves
  the same list at [`/third-party-licenses.txt`](https://www.sphpnp.com/third-party-licenses.txt).
  `npm run licenses` regenerates it, and a test fails if a copyleft or unlicensed package is added.

## Regulatory and compliance

**Rajat Finance** (www.sphpnp.com) is an Authorised Person (AP) of **Shri Parasram Holdings Pvt. Ltd.**
(trading as *Parasram India*), a SEBI-registered stockbroker operating in Panipat, Haryana since 1970.
Panipat branch: Shakuntala Complex, Palika Bazaar, Panipat, Haryana.

### Registrations

| Body | Registration |
|---|---|
| SEBI : Stock Broker (NSE, BSE, MCX & MSEI) | INZ000220838 |
| SEBI : Commodity (MCX & NCDEX) | INZ000033839 |
| CDSL (Depository Participant) | IN-DP-47-2015 · DP ID 12058200 |
| NSDL (Depository Participant) | IN-DP-NSDL-194-2001 · DP ID IN302365 |
| AMFI (Mutual Fund Distributor) | ARN-35616 |
| CIN | U67120DL1994PTC060726 |

Verified against the official disclosure published on
[parasramindia.com](https://www.parasramindia.com).

### Compliance officer

**Mr. Vivek Sheel Aggarwal** · [compliance@sphpl.com](mailto:compliance@sphpl.com)
011-47000044 / 9999796260 (Corporate Office) · Mon–Sat, 9:00–18:00 IST

### Investor grievance redressal

Escalate in order:

1. **Branch / Compliance Officer** : [compliance@sphpl.com](mailto:compliance@sphpl.com)
2. **Stock exchange** : [NSE Investor Helpline](https://investorhelpline.nseindia.com/) ·
   [BSE Investor Services](https://www.bseindia.com/investor.html)
3. **SEBI SCORES** : [scores.sebi.gov.in](https://scores.sebi.gov.in) (if unresolved after 30 days)
4. **Online Dispute Resolution** : [smartodr.in](https://smartodr.in/login)

Other channels: KYC helpdesk 011-4700-0000 (ext. 64/65/66) ·
[kyc@sphpl.com](mailto:kyc@sphpl.com) · trading-account freeze:
[stoptrade@sphpl.com](mailto:stoptrade@sphpl.com)

The site's [Investor Corner](https://www.sphpnp.com/investor-corner) carries the full SEBI-mandated
disclosures, investor charter, and firm-level policy documents. See also
[Terms of Use](https://www.sphpnp.com/terms), [Privacy Policy](https://www.sphpnp.com/privacy-policy),
[Disclaimer](https://www.sphpnp.com/disclaimer), and [Cookie Policy](https://www.sphpnp.com/cookie-policy).

### Risk disclosure

> Investments in the securities market are subject to market risks. Read all related documents
> carefully before investing.

Nothing in this repository, including any content, calculator, market data, or AI-generated output,
constitutes investment advice or a recommendation to buy or sell any security. Market data may be
delayed, incomplete, or inaccurate. Past performance is not indicative of future results. No assured
returns are guaranteed.

> **Note:** the identifiers above were cross-checked against the official disclosure on
> [parasramindia.com](https://www.parasramindia.com). They are reproduced here for reference only; the
> authoritative versions remain those published by the firm and by the respective regulator and
> exchange websites.

## Contact

| Topic | Contact |
|---|---|
| This repository: security, licensing, corrections | [contact@adityarajgoel.com](mailto:contact@adityarajgoel.com) |
| Panipat branch: accounts, services, general queries | [anil@sphpnp.com](mailto:anil@sphpnp.com) |
| Compliance Officer: Mr. Vivek Sheel Aggarwal | [compliance@sphpl.com](mailto:compliance@sphpl.com) |
