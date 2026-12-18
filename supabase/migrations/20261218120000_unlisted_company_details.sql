-- A details table for the unlisted company pages
-- (/unlisted-space/:slug). Both dealer feeds are the firm's own buy/sell services; the
-- site uses their data without naming them.

-- One row per company (match_key, the same key the quotes use), refreshed by the
-- sync-unlisted-details function a few companies at a time.
create table if not exists unlisted_company_details (
  match_key          text primary key,
  company_name       text not null,
  -- Plain-text paragraphs; no markup is stored, so none can reach the page.
  about              jsonb not null default '[]'::jsonb,
  isin               text,
  shares_outstanding bigint check (shares_outstanding is null or shares_outstanding > 0),
  -- [[date, price], ...] oldest first.
  price_series       jsonb not null default '[]'::jsonb,
  -- Annual rows in rupees crore, newest first (unlisted-company.ts AnnualFinancials).
  financials         jsonb not null default '[]'::jsonb,
  -- { year, holders: [{ name, pct }] } for the latest year, or null.
  shareholding       jsonb,
  -- Recent headlines naming the company: [{ title, source, url, published_at }], newest first.
  news               jsonb not null default '[]'::jsonb,
  -- Null until a page has parsed; a row with only attempted_at is a company still failing.
  -- When the job last tried this company, saved or not: a page that keeps failing waits
  -- its turn instead of heading every batch.
  attempted_at       timestamptz not null default now(),
  -- When a page last parsed and saved; null while the company has never parsed.
  fetched_at         timestamptz
);

alter table unlisted_company_details enable row level security;

DROP POLICY IF EXISTS "Public can view unlisted company details" ON unlisted_company_details;
create policy "Public can view unlisted company details"
  on unlisted_company_details for select
  using (true);

create index if not exists unlisted_company_details_attempted_idx
  on unlisted_company_details (attempted_at);
