<div align="center">

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="src/assets/brand/wordmark-inverse.svg">
  <img src="src/assets/brand/wordmark.svg" alt="Rajat Finance" height="56">
</picture>

**Free, login-free Indian stock research. Data and education, never tips.**

[![CI](https://github.com/AdityaRajGoel/sphpnp/actions/workflows/ci.yml/badge.svg)](https://github.com/AdityaRajGoel/sphpnp/actions/workflows/ci.yml)
[![License: MIT](https://img.shields.io/badge/license-MIT-blue.svg)](LICENSE)
[![Live site](https://img.shields.io/badge/live-www.sphpnp.com-0b5fff.svg)](https://www.sphpnp.com)
[![PRs welcome](https://img.shields.io/badge/PRs-welcome-brightgreen.svg)](CONTRIBUTING.md)

<img src="docs/images/readme/desktop-home.webp" alt="Rajat Finance home page: Nifty 50 hero, index cards and IPO summary" width="900">

</div>

## What it is

[www.sphpnp.com](https://www.sphpnp.com) is **Rajat Finance**, a free market-research site for Indian
investors. It covers NSE and BSE stocks, IPOs, F&O, currency and commodity derivatives, mutual funds,
FII/DII flows, bulk and block deals, and the Indian economy. There is no sign-up and no paywall.
Every number is shown with a plain-language note on what it means.

Rajat Finance is an Authorised Person (AP) of **Shri Parasram Holdings Pvt. Ltd.**, a SEBI-registered
stockbroker (details under [Regulatory and compliance](#regulatory-and-compliance)).

> **Not advice.** Rajat Finance is not a SEBI-registered Research Analyst or Investment Adviser. The
> site shows data and education only: no buy or sell calls, no ratings, no price targets. The AI
> assistant answers from the site's own data and is not investment advice either.

This repository holds the whole stack: the React app, the Deno edge functions, the database
migrations, and the scripts and cron jobs that run the single server behind it.

## Features

<table>
  <tr>
    <td width="50%" valign="top">
      <img src="docs/images/readme/desktop-stock-page.webp" alt="Stock page for Reliance Industries with price history and key numbers"><br>
      <b>Stock pages</b><br>
      Price history, 52-week position, peers, filings, news and key metrics for 2,000+ NSE stocks.
    </td>
    <td width="50%" valign="top">
      <img src="docs/images/readme/desktop-screener.webp" alt="Stock screener with filters"><br>
      <b>Screener</b><br>
      Filter the full NSE universe on 60+ metrics, or type your own query. CSV download included.
    </td>
  </tr>
  <tr>
    <td width="50%" valign="top">
      <img src="docs/images/readme/desktop-ipo-tracker.webp" alt="IPO tracker with GMP warning"><br>
      <b>IPO Central</b><br>
      Dates, price bands, subscription and issue details. Grey market premium is shown only with a
      clear warning, never as a verdict.
    </td>
    <td width="50%" valign="top">
      <img src="docs/images/readme/desktop-currency-derivatives.webp" alt="Currency futures and options page"><br>
      <b>Derivatives and markets</b><br>
      F&amp;O, currency derivatives, volatility, delivery data, 52-week tracker, commodities and global markets.
    </td>
  </tr>
  <tr>
    <td width="50%" valign="top">
      <img src="docs/images/readme/desktop-bulk-block-investors.webp" alt="Bulk and block deals by investor"><br>
      <b>Bulk and block deals</b><br>
      Daily deals from NSE, plus a page per investor. FII/DII flows sit alongside.
    </td>
    <td width="50%" valign="top">
      <img src="docs/images/readme/desktop-economy.webp" alt="Economy page with CPI, IIP and rates"><br>
      <b>Economy</b><br>
      CPI, IIP, WPI, policy rates and an economic calendar, from MoSPI, RBI and FBIL.
    </td>
  </tr>
  <tr>
    <td colspan="2" valign="top">
      <img src="docs/images/readme/desktop-ask-ai.webp" alt="Ask AI panel open on a stock page" width="100%"><br>
      <b>Ask AI</b><br>
      A research assistant on every page. It answers from the site's data, can add recent news
      headlines, and falls back across several model providers. See <a href="#ai-assistant">AI assistant</a>.
    </td>
  </tr>
</table>

Also on the site: mutual funds and ETFs, results calendar, surveillance lists, sector and index pages,
a glossary and learning centre, SIP, lumpsum, SWP, CAGR, XIRR and tax calculators, brokerage and
margin calculators, watchlist and portfolio pages, a PWA install, and Hindi
translations.

### On a phone

<table>
  <tr>
    <td><img src="docs/images/readme/phone-home.webp" alt="Home page on a phone" width="190"></td>
    <td><img src="docs/images/readme/phone-stock-page.webp" alt="Stock page on a phone" width="190"></td>
    <td><img src="docs/images/readme/phone-screener.webp" alt="Screener on a phone" width="190"></td>
    <td><img src="docs/images/readme/phone-bulk-block-deals.webp" alt="Bulk and block deals on a phone" width="190"></td>
  </tr>
</table>

## Architecture

One VPS runs everything. Sources are fetched on a schedule, written to Postgres, and read by the
browser through PostgREST. Pages are prerendered, so crawlers and first paint get real HTML.

```mermaid
flowchart LR
  subgraph SRC["Data sources"]
    direction TB
    EX["NSE, BSE, MCX"]
    GOV["AMFI, RBI, MoSPI, SEBI, FBIL"]
    OTH["Other feeds and news"]
  end

  subgraph VPS["Single VPS"]
    direction LR
    CRON["cron: sync.sh and jobs"]
    HOST["Host Node fetchers<br/>scripts/host-*.mts"]
    EDGE["Deno edge functions<br/>sync-*, fetch-*"]
    DB[("Postgres + TimescaleDB")]
    REST["PostgREST"]
    NGINX["nginx<br/>Brotli, HTTP/2"]
    AI["ai-stock-analysis"]
    AUTH["Authelia 2FA"]
    ADMIN["Admin tools"]
  end

  GH["GitHub Actions<br/>AMFI fetch"]
  LLM["LLM providers<br/>Groq first"]
  NEWS["Google News headlines"]
  APP["React app<br/>static prerendered pages"]
  USER(("Visitor"))

  EX --> EDGE
  GOV --> EDGE
  OTH --> EDGE
  EX -. "blocks Deno" .-> HOST
  GH --> EDGE
  CRON --> EDGE
  CRON --> HOST
  HOST --> DB
  EDGE --> DB
  DB --> REST
  REST --> APP
  NGINX --> APP
  APP --> USER
  USER --> NGINX
  APP -->|"Ask AI"| AI
  AI --> DB
  AI --> NEWS
  AI --> LLM
  USER -->|"admin"| AUTH
  AUTH --> ADMIN
  ADMIN --> DB
```

Why two kinds of fetcher: some sources (BSE, MCX, parts of NSE) refuse requests from Deno's network
stack. Those are fetched by Node scripts on the host (`scripts/host-*.mts`, run by the shell wrappers
in `infra/vps/jobs/`) and posted into the same tables. See [docs/data-sources.md](docs/data-sources.md)
and [docs/data-feeds.md](docs/data-feeds.md).

## Data pipeline

Syncs run on a cron schedule ([`sphpnp-sync.cron`](infra/vps/jobs/sphpnp-sync.cron)). Market-hours
jobs poll often; end-of-day jobs run after the close. A separate hourly check watches the data itself,
because a sync can report success while its source has frozen.

```mermaid
sequenceDiagram
  autonumber
  participant C as cron
  participant S as sync.sh
  participant F as Edge function or host fetcher
  participant U as Upstream source
  participant D as Postgres
  participant W as freshness.sh
  participant N as Alert (ntfy)

  C->>S: scheduled run (flock prevents overlap)
  S->>F: call sync-* with shared secret
  F->>U: fetch with browser-like headers
  U-->>F: rows
  F->>D: upsert, paged writes
  S-->>C: log line in sync log
  Note over W,D: every hour
  W->>D: newest content date and last fetch time per dataset
  alt dataset stale
    W->>N: one alert until it recovers
  else fresh
    W-->>W: write freshness report
  end
```

The nightly site build runs from the same cron (the daily backup to the server, with an offsite copy to
R2, runs separately at 03:15):

```mermaid
flowchart TD
  T["04:30 cron"] --> B{"Market hours?<br/>Mon-Fri 09:00-15:45 IST"}
  B -- "yes" --> P["Set pending flag, skip"]
  P --> Q["15:50 run publishes it"]
  B -- "no" --> R["npm run build"]
  Q --> R
  R --> S["vite build"]
  S --> M["generate sitemap"]
  M --> PR["prerender every page with headless Chrome"]
  PR --> V{"deploy-site.sh checks:<br/>required files, 300+ pages,<br/>canonicals, stock pages in sitemap"}
  V -- "fail" --> K["Live site untouched"]
  V -- "pass" --> L["Copy to releases/STAMP"]
  L --> SW["Switch current symlink"]
```

## How a stock page loads

```mermaid
sequenceDiagram
  autonumber
  participant B as Browser
  participant N as nginx
  participant R as React app
  participant Q as TanStack Query
  participant P as PostgREST
  participant D as Postgres

  B->>N: GET /stock/RELIANCE
  N-->>B: prerendered HTML (static file from current release)
  Note over B: Content and metadata visible immediately
  B->>N: JS, CSS (hashed, cached)
  B->>R: hydrate
  R->>Q: request quote, history, metrics
  Q->>P: REST calls (anon key, Row Level Security)
  P->>D: SQL
  D-->>P: rows
  P-->>Q: JSON
  Q-->>R: cached and refreshed data
  R-->>B: live price, charts, tables
```

## AI assistant

The assistant lives in [`supabase/functions/ai-stock-analysis`](supabase/functions/ai-stock-analysis).
Providers run in order inside one shared deadline (52 seconds, set in
[`_shared/ai-cascade.ts`](supabase/functions/_shared/ai-cascade.ts)), and each step gets only the time
that is left. That stops slow providers from stacking their timeouts.

```mermaid
flowchart TD
  Q["Question + current page route"] --> V["Validate and trim input, rate limit per client"]
  V --> C{"Cached answer?"}
  C -- "yes" --> OUT
  C -- "no" --> CTX["Assemble context from the database<br/>quotes, fundamentals, filings, deals"]
  CTX --> W{"Needs web context?"}
  W -- "yes" --> NW["Fetch recent headlines"]
  W -- "no" --> PR
  NW --> PR["Build prompt with analysis role and compliance rules"]
  PR --> G["Groq models"]
  G -- "fail or timeout" --> CE["Cerebras"]
  CE -- "fail or timeout" --> GE["Gemini"]
  GE -- "fail or timeout" --> OR["OpenRouter"]
  OR -- "fail or timeout" --> NV["NVIDIA"]
  NV -- "fail or timeout" --> BY["Bytez"]
  G -- "answer" --> OUT
  CE -- "answer" --> OUT
  GE -- "answer" --> OUT
  OR -- "answer" --> OUT
  NV -- "answer" --> OUT
  BY -- "answer" --> OUT
  OUT["Answer with sources, no buy or sell advice"]
```

Providers without a configured key are skipped. If every step fails, the user gets a clear error, not
a partial guess.

## Deploy and release

```mermaid
flowchart LR
  DEV["git push or pull request"] --> CI
  subgraph CI["GitHub Actions: ci.yml"]
    direction TB
    T1["tsc typecheck"] --> T2["Vitest"] --> T3["vite build"] --> T4["ESLint, zero warnings"] --> T5["Playwright smoke tests"]
    T5 --> T6["Docker image build"]
  end
  CI --> OK{"Green?"}
  OK -- "no" --> FIX["Fix and push again"]
  OK -- "yes" --> RS["rsync to /opt/sphpnp/app<br/>on the VPS"]
  RS --> BS["build-site.sh<br/>build, prerender"]
  BS --> DS["deploy-site.sh<br/>validate dist"]
  DS --> REL["releases/STAMP"]
  REL --> LINK["current symlink switched atomically"]
  LINK --> HC["VPS health check<br/>site, API, headers, certs"]
  LINK -. "rollback" .-> OLD["Point current at an older release"]
```

CI does not deploy by itself; the push to the server is a manual `rsync` described in
[`infra/vps/README.md`](infra/vps/README.md). The server keeps the last few releases, so a rollback is
one symlink change.

## Tech stack

| Layer | What |
|---|---|
| Frontend | Vite, React 18, TypeScript, Tailwind CSS, shadcn/ui, React Router, TanStack Query, Recharts, motion, Zod |
| Rendering | Static prerender at build time (headless Chrome), hydrated on the client, PWA |
| Backend | Self-hosted Supabase: Postgres with TimescaleDB, PostgREST, Storage, and Deno edge functions |
| Server | One Ubuntu VPS, nginx (Brotli, HTTP/2, Let's Encrypt), Docker for Supabase and ops tools |
| Jobs | cron plus `infra/vps/jobs/*.sh`, Node fetchers in `scripts/host-*.mts`, two GitHub workflows for blocked sources |
| Admin | Dashboards and tools behind Authelia two-factor sign-in |
| Quality | Vitest, Playwright, ESLint, TypeScript strict checks, a pre-commit secret scan |

## Repository structure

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
docs/                data sources, data feeds, design system, runbooks
.github/             CI, issue forms, scheduled workflows
```

## Getting started

Requires **Node.js 22+**.

```sh
git clone https://github.com/AdityaRajGoel/sphpnp
cd sphpnp
npm install
cp .env.example .env    # then fill in your Supabase values
npm run dev
```

The dev server runs on <http://localhost:8080>.

### Environment

Only `VITE_*` variables belong in `.env`. They are **embedded in the client bundle and are public by
design**. The Supabase anon key is safe to expose because every table is protected by Row Level
Security.

```sh
VITE_SUPABASE_URL=https://api.sphpnp.com
VITE_SUPABASE_PUBLISHABLE_KEY=your-anon-public-key
VITE_SUPABASE_PROJECT_ID=self-hosted
```

Server-side secrets are **never** stored in this repo or in `.env`. On the VPS they live in
`/opt/supabase/functions.env` (mode 600) and are read through `Deno.env` inside edge functions:

```sh
OPENROUTER_API_KEY=...   # one of the AI providers
GROQ_API_KEY=...         # + _SECOND/_THIRD/_FOURTH for quota rotation
GEMINI_API_KEY=...       # + _SECOND
SYNC_SECRET=...          # guards the scheduled sync functions
TELEGRAM_BOT_TOKEN=...
TELEGRAM_WEBHOOK_SECRET=...
ADMIN_PASSWORD=...
```

See [`.env.example`](.env.example) for the full annotated list.

## Scripts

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

## Testing and CI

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

## Hosting

Production runs on a single VPS. Everything needed to rebuild it is in
[`infra/vps`](infra/vps/README.md): bootstrap scripts, the Supabase Docker config, nginx for
`www.sphpnp.com`, `api.sphpnp.com` and `staging.sphpnp.com`, the sync and backup cron jobs, and the
restore steps. Operational notes are in [`docs/runbooks`](docs/runbooks).

For a quick local preview without prerendering:

```sh
docker compose up --build   # http://localhost:8090
```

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

## License

- **Code:** [MIT](LICENSE).
- **Documentation:** [CC BY 4.0](LICENSE-docs.md).
- **Not covered:** brand assets, names and logos, regulatory identifiers, and third-party market data
  are excluded. See [NOTICE.md](NOTICE.md) for the full list.

Third-party dependencies remain under their own licenses.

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
