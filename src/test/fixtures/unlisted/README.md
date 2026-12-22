# Unlisted price-list fixtures

These parsers read other sites' markup, which changes without warning and takes the parser to
**zero rows** rather than to wrong rows: a failure that is invisible in the repository and only
shows up when a scheduled run goes red. That happened on 2026-08-12:

```json
{"upserted":23,"failures":["<source>: parsed 0 quotes (markup likely changed)"]}
```

Source B had moved from a server-rendered price table to a Next.js app. The old parser matched
`"<company> Unlisted Shares ₹1,234.56"` as *adjacent text*; in the new markup a sector line, a
category pill and a "Price" label sit between the name and the figure. Both sources now ship
their lists as escaped JSON in the Next.js RSC flight payload, which is what the parser reads.

The sources are private and are not named in this repository: their names and addresses are
server settings (`supabase/functions/_shared/private-sources.ts`). Keep it that way when
refreshing a fixture.

## `price-list-b.html`

**Reduced, not whole.** It holds the two arrays the parser reads, in the page's own escaping
(the escaping is the thing under test), with only these fields:

| Array | Rows | Fields | Why it is used |
| --- | --- | --- | --- |
| `data` | 30 | name, price, slug, sector, isin | The price-list page itself: richer, but only its first page of companies |
| `stocks` | 62 | name, price, slug | The home ticker: thinner, but a wider set |

Checked when it was reduced: the parser returns the same **73 quotes**, field for field, as it
did from the page captured on 2026-08-12.

`data` is read first so its richer fields win a collision. Across the 18 companies present in
both there were **zero price disagreements**. Reading only one array would halve coverage.

Known content, useful as anchors:

- `A V Thomas & Co. Limited Unlisted Shares`: ₹27,300.00, slug
  `a-v-thomas-and-company-ltd-unlisted-shares`. Also exercises the ampersand escape.
- `Cultfit Healthcare Private Limited Unlisted Share`: published at price `0`. Zero is a
  placeholder, not a price, and must never reach the site.
- `NSE India Unlisted Shares`: in `stocks` but not in the first page of `data`, so it pins the
  merge.

## Refreshing a fixture

When a scheduled run reports `parsed 0 quotes` for a source, capture that page again, reduce it
to the fields above, and let the tests tell you what moved. Do not adjust assertions to match a
page nobody has inspected. Prices here are indicative rates on the capture date and are not
presented as current anywhere.
