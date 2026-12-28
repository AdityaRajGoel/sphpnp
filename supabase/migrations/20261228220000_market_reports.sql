-- Whole published reports behind the deeper global pages, one row each: the oil balance (US EIA),
-- world crops (USDA), the Bitcoin network, who holds crypto (SEC) and each large investor's
-- quarterly form ("investor:<slug>"). Written by sync-world and sync-sec; pages only read.
create table if not exists market_reports (
  key        text primary key,
  data       jsonb not null,
  source     text not null,
  -- The day or month the figures are for.
  as_of      date not null,
  fetched_at timestamptz not null default now()
);
alter table market_reports enable row level security;
drop policy if exists "Public can view market reports" on market_reports;
create policy "Public can view market reports" on market_reports for select using (true);
revoke all on market_reports from anon, authenticated;
grant select on market_reports to anon, authenticated;

-- Agmarknet's average mandi price of each crop, a row a day. The source shows three days at a time,
-- so the history here is ours to keep.
create table if not exists mandi_prices (
  crop       text not null,
  crop_group text not null,
  price_date date not null,
  -- Rupees a quintal; arrivals in tonnes; the season's minimum support price where the crop has one.
  price      numeric not null check (price > 0),
  arrivals   numeric,
  msp        numeric,
  fetched_at timestamptz not null default now(),
  primary key (crop, price_date)
);
create index if not exists mandi_prices_date_idx on mandi_prices (price_date);
alter table mandi_prices enable row level security;
drop policy if exists "Public can view mandi prices" on mandi_prices;
create policy "Public can view mandi prices" on mandi_prices for select using (true);
revoke all on mandi_prices from anon, authenticated;
grant select on mandi_prices to anon, authenticated;
