-- More NSE disclosures: SEBI takeover-code Reg 29 acquisitions and sales, credit
-- ratings, the NSE symbol on announcements, and the ETF board with NAV.
-- Fed by sync-market-data (datasets "sast", "credit_ratings", "announcements", "etfs").

-- nse_sast_disclosures: one row per acquirer per Reg 29 filing. Shares are shares;
-- pct_* are percent of the company's paid-up capital.
create table if not exists nse_sast_disclosures (
  application_no   text not null,
  acquirer_name    text not null,
  symbol           text not null,
  company          text,
  side             text not null check (side in ('acquisition', 'sale', 'both', 'other')),
  reg_type         text,
  security_type    text,
  mode             text,
  shares_acquired  numeric,
  shares_sold      numeric,
  shares_after     numeric,
  pct_acquired     numeric,
  pct_sold         numeric,
  pct_after        numeric,
  promoter         boolean not null default false,
  txn_from         date,
  txn_to           date,
  disclosed_at     timestamptz,
  attachment_url   text,
  fetched_at       timestamptz not null default now(),
  primary key (application_no, acquirer_name)
);
create index if not exists nse_sast_symbol_idx on nse_sast_disclosures (symbol, disclosed_at desc);
create index if not exists nse_sast_disclosed_idx on nse_sast_disclosures (disclosed_at desc);

-- nse_credit_ratings: one row per rated instrument per filing. symbol is the listed
-- issuer's NSE symbol where it could be matched (equity ISIN or exact name), else null.
create table if not exists nse_credit_ratings (
  app_id        text not null,
  isin          text not null,
  symbol        text,
  company       text not null,
  agency        text,
  rating        text not null,
  outlook       text,
  action        text not null,
  rating_date   date,
  prev_rating   text,
  prev_agency   text,
  prev_outlook  text,
  broadcast_at  timestamptz,
  xbrl_url      text,
  fetched_at    timestamptz not null default now(),
  primary key (app_id, isin)
);
create index if not exists nse_ratings_symbol_idx on nse_credit_ratings (symbol, rating_date desc) where symbol is not null;
create index if not exists nse_ratings_broadcast_idx on nse_credit_ratings (broadcast_at desc);

-- The announcements table was keyed by company name only; the JSON API names the symbol.
alter table nse_announcements add column if not exists symbol text;
create index if not exists nse_announcements_symbol_idx on nse_announcements (symbol, published_at desc) where symbol is not null;

-- nse_etfs: NSE's ETF board, replaced each run. price and nav are rupees a unit,
-- value is rupees traded, premium_pct is price against the previous day's NAV.
create table if not exists nse_etfs (
  symbol          text primary key,
  underlying      text,
  price           numeric not null,
  prev_close      numeric,
  change_pct      numeric,
  nav             numeric,
  premium_pct     numeric,
  volume          numeric,
  value           numeric,
  week52_high     numeric,
  week52_low      numeric,
  change_30d_pct  numeric,
  change_1y_pct   numeric,
  nav_date        date,
  as_of           timestamptz,
  updated_at      timestamptz not null default now()
);

alter table nse_sast_disclosures enable row level security;
alter table nse_credit_ratings enable row level security;
alter table nse_etfs enable row level security;

drop policy if exists "Public can view SAST disclosures" on nse_sast_disclosures;
create policy "Public can view SAST disclosures" on nse_sast_disclosures for select using (true);
drop policy if exists "Public can view credit ratings" on nse_credit_ratings;
create policy "Public can view credit ratings" on nse_credit_ratings for select using (true);
drop policy if exists "Public can view ETFs" on nse_etfs;
create policy "Public can view ETFs" on nse_etfs for select using (true);

-- Writes come only from the service role (sync-market-data).
