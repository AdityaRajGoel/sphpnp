# Contributing

Thanks for helping. Rajat Finance aims to be the most useful free stock research site for Indian
investors, and contributions of every size are welcome: bug reports, data corrections, ideas,
documentation and code.

The code is licensed under the [GNU AGPL v3 or later](LICENSE). By opening a pull request you agree that your
contribution is licensed under the same terms (documentation under [CC BY 4.0](LICENSE-docs.md)). No separate
agreement is needed. Please follow the [code of conduct](CODE_OF_CONDUCT.md).

## Ways to contribute

| You want to | Do this |
|---|---|
| Report a broken page or a layout problem on your phone or tablet | [Open a bug report](https://github.com/AdityaRajGoel/sphpnp/issues/new?template=bug_report.yml) with the URL and your device. |
| Correct a wrong or out-of-date number, date or name | [Report a data error](https://github.com/AdityaRajGoel/sphpnp/issues/new?template=data_error.yml) with a link to the correct source. |
| Suggest data, a tool or a page | [Suggest a feature](https://github.com/AdityaRajGoel/sphpnp/issues/new?template=feature_request.yml). |
| Fix something or build something | Look for issues labelled `good first issue` or `help wanted`, comment that you are taking it, then open a pull request. For anything large, open an issue first so we can agree the approach. |
| Report a security vulnerability | **Privately**, by email: see [`SECURITY.md`](SECURITY.md). Never in a public issue. |

## Ground rules for the site

The site is run by an Authorised Person of a SEBI-registered stockbroker. It is **not** a Research
Analyst or Investment Adviser, so some things can't be merged, however useful:

- **No advice.** No buy/sell/hold calls, ratings, scores, "undervalued" labels, price targets,
  or green/red verdict colours. Showing a price change in green or red is fine; judging a stock
  is not.
- **Data from its publisher.** Use official or public sources (NSE, BSE, MCX, SEBI, RBI, AMFI,
  MoSPI, company filings) and credit the source and date on the page. Don't copy data, text or
  scores from other research sites, and don't use news publishers' RSS feeds. Google News
  headlines with a link are fine.
- **Polite fetching.** Respect rate limits. Don't disguise requests to get past a site that
  blocks them.
- **Free and login-free.** Features must work without an account and stay free.

## Development setup

Requires Node.js 22 or later.

```sh
git clone https://github.com/AdityaRajGoel/sphpnp
cd sphpnp
npm ci                  # also enables the pre-commit secret scan
cp .env.example .env    # see below
npm run dev             # http://localhost:8080
```

For `.env`, point the app at the public API so pages load real data:

```sh
VITE_SUPABASE_URL=https://api.sphpnp.com
VITE_SUPABASE_PUBLISHABLE_KEY=<the anon key>   # public; copy it from the live site's network requests
VITE_SUPABASE_PROJECT_ID=self-hosted
```

The anon key is public by design (it ships in the site's JavaScript); row-level security limits what it can do.
You don't need any server secret to work on the frontend.

Backend work (edge functions in `supabase/functions`, migrations in `supabase/migrations`) can be
tested with unit tests and fixtures (`src/test/fixtures`). Maintainers deploy it.

## Before you open a pull request

Run the same checks as CI:

```sh
npx tsc -p tsconfig.app.json --noEmit
npx tsc -p tsconfig.node.json --noEmit
npx eslint . --max-warnings=0
npx vitest run
npx vite build
```

- Keep pull requests focused: one fix or feature each.
- Add or update a test for any logic you change (parsers, calculations, formatting).
- For UI changes, attach screenshots at phone (390 px) and desktop width.
- Adding a page? Register it in both `scripts/prerender.js` and `scripts/generate-sitemap.js`.
- Never commit secrets. The pre-commit hook blocks common key formats; if it flags a reviewed
  false positive, add `secret-scan:allow` to that line instead of using `--no-verify`.
- Use [Conventional Commits](https://www.conventionalcommits.org/) messages: `feat:`, `fix:`,
  `docs:`, `refactor:`, `test:`, `chore:`.

A maintainer reviews every pull request. Changes reach the live site only after a maintainer
merges and deploys them.

## Not the right place for

- **Investor grievances or complaints:** use the [Investor Corner](https://www.sphpnp.com/investor-corner)
  or the Compliance Officer, Mr. Vivek Sheel Aggarwal, at
  [compliance@sphpl.com](mailto:compliance@sphpl.com). A GitHub issue is not a recorded grievance channel.
- **Account, trading or service queries:** contact the Panipat branch at
  [anil@sphpnp.com](mailto:anil@sphpnp.com).
- **Investment advice:** nothing here is advice, and we can't give any.
