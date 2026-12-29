-- How much of its sales and purchases an IPO company has with its largest customers and suppliers,
-- and who works for it, as its prospectus prints them. Shares are in percent, latest period first:
-- trade: { "customers": { "periods": [{ "end", "months" }], "top": [{ "count", "shares" }],
--          "named": [{ "name", "shares", "symbol" }] } | null, "suppliers": the same | null }
--        (ProspectusTrade in _shared/prospectus-trade.ts; only companies are named, never a person)
-- staff: { "total", "on", "departments": [{ "name", "count" }] } | null (_shared/prospectus-staff.ts)
alter table ipo_company_facts
  add column if not exists trade jsonb not null default '{"customers": null, "suppliers": null}',
  add column if not exists staff jsonb,
  -- Documents linked to this issue that are another company's: never shown, and nothing read from them is.
  add column if not exists wrong_urls text[] not null default '{}';
