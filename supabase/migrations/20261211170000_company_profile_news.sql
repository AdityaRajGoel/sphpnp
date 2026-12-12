-- Company profile (BSE CorpInfoNew + ComHeadernew) for the stock page's About card, and the
-- indexes the per-stock News & filings timeline and the /updates hub read through.
-- Public read, service-role writes; every statement is idempotent.

-- One row per tracked stock. Facts only, as BSE publishes them; website_url has passed
-- the http/https check in _shared/company-profile.ts. content_hash lets the weekly
-- refresh skip a stock whose profile did not change (it then only moves checked_at).
create table if not exists public.company_profiles (
  symbol            text primary key,
  bse_code          text not null,
  isin              text,
  website_url       text,
  registered_address text,
  ir_email          text,
  registrar_name    text,
  registrar_email   text,
  registrar_website text,
  cin               text,
  listing_date      date,
  market_lot        integer,
  -- [{ name, registration_no }] statutory auditors; secretarial auditor is one name.
  auditors          jsonb not null default '[]'::jsonb,
  secretarial_auditor text,
  -- BSE's four-level classification, broadest first.
  sector            text,
  industry          text,
  industry_group    text,
  sub_industry      text,
  content_hash      text not null,
  updated_at        timestamptz not null default now(),
  checked_at        timestamptz not null default now()
);
create index if not exists company_profiles_checked_idx on public.company_profiles (checked_at);

-- Board members and key managerial personnel, in BSE's order. Replaced as a set when the profile changes.
create table if not exists public.company_directors (
  symbol      text not null references public.company_profiles (symbol) on delete cascade,
  position    integer not null,
  name        text not null,
  designation text not null,
  primary key (symbol, position)
);

alter table public.company_profiles enable row level security;
alter table public.company_directors enable row level security;
drop policy if exists "company_profiles public read" on public.company_profiles;
create policy "company_profiles public read" on public.company_profiles for select using (true);
drop policy if exists "company_directors public read" on public.company_directors;
create policy "company_directors public read" on public.company_directors for select using (true);

-- The timeline reads announcements by symbol (index exists) and result filings by company
-- name; the hub reads announcements market-wide filtered by subject.
create index if not exists nse_result_filings_company_idx on public.nse_result_filings (company, published_at desc);
create index if not exists nse_announcements_subject_idx on public.nse_announcements (subject, published_at desc);
-- /updates reads the newest BSE filings market-wide (the existing index starts with symbol).
create index if not exists bse_announcements_published_idx on public.bse_announcements (published_at desc nulls last);
