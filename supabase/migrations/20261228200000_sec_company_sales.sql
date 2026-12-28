-- Where a US company's sales come from (by product, segment and region), read by sync-sec from the
-- tagged data beside its newest yearly report. Shown on its page under /global-markets/us.
alter table sec_companies
  -- SalesSplit in _shared/sec-sales.ts, whole units of the report's own currency. Null when the report gives no split that adds up.
  add column if not exists sales      jsonb,
  -- The yearly report it was read from: a newer one in "filings" means it is due again.
  add column if not exists sales_from text,
  add column if not exists sales_at   timestamptz;
