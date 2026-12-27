-- One row for each sizeable listed company outside India (about 4,600), for the screener, movers,
-- sector and results pages under /global-markets. Written a few times a day by
-- sync-world {"step":"stocks"}; StockRow in _shared/world-stocks.ts names the columns.
create table if not exists world_stocks (
  symbol            text primary key,
  market            text not null,
  -- Its address: /global-markets/<market>/<slug>.
  slug              text not null,
  name              text not null,
  legal_name        text not null,
  sector            text not null,
  currency          text not null,
  price             double precision not null,
  price_inr         double precision,
  day               double precision,
  year              double precision,
  high52            double precision,
  low52             double precision,
  off_high          double precision,
  off_low           double precision,
  vs_ma50           double precision,
  vs_ma200          double precision,
  cap_usd           double precision not null,
  cap_inr           double precision,
  avg_volume        double precision,
  turnover_usd      double precision not null default 0,
  volume_ratio      double precision,
  pe                double precision,
  pb                double precision,
  eps               double precision,
  dividend_yield    double precision,
  -- From the company's accounts, so empty until world_instruments has them.
  roe               double precision,
  margin            double precision,
  debt_equity       double precision,
  revenue_growth    double precision,
  next_results      date,
  results_estimated boolean,
  -- The one listing that stands for a company listed in several markets.
  home              boolean not null,
  rank              integer not null,
  as_of             date not null,
  updated_at        timestamptz not null default now(),
  unique (market, slug)
);
create index if not exists world_stocks_market_cap on world_stocks (market, cap_usd desc);
create index if not exists world_stocks_sector_cap on world_stocks (sector, cap_usd desc) where home;
create index if not exists world_stocks_results on world_stocks (next_results, cap_usd desc) where next_results is not null;

alter table world_stocks enable row level security;
drop policy if exists "Public can view world stocks" on world_stocks;
create policy "Public can view world stocks" on world_stocks for select using (true);
revoke all on world_stocks from anon, authenticated;
grant select on world_stocks to anon, authenticated;

-- What a company is and who owns it: Profile in _shared/world-profile.ts.
alter table world_instruments add column if not exists profile jsonb;

-- A market's and a sector's day in one line each, so no page has to read every company to say it.
create or replace view world_breadth with (security_invoker = true) as
  select market, sector, count(*)::int as companies,
    count(*) filter (where day > 0)::int as rose, count(*) filter (where day < 0)::int as fell,
    count(*) filter (where year > 0)::int as up_year, count(*) filter (where year is not null)::int as with_year,
    sum(cap_usd) as cap_usd,
    -- Each company counts by its size, as in an index.
    sum(day * cap_usd) / nullif(sum(cap_usd) filter (where day is not null), 0) as day,
    percentile_cont(0.5) within group (order by year) as year_median,
    percentile_cont(0.5) within group (order by pe) as pe_median,
    percentile_cont(0.5) within group (order by dividend_yield) as yield_median,
    max(as_of) as as_of
  from world_stocks
  group by grouping sets ((market), (market, sector));
create or replace view world_sector_breadth with (security_invoker = true) as
  select sector, count(*)::int as companies,
    count(*) filter (where day > 0)::int as rose, count(*) filter (where day < 0)::int as fell,
    sum(cap_usd) as cap_usd,
    sum(day * cap_usd) / nullif(sum(cap_usd) filter (where day is not null), 0) as day,
    percentile_cont(0.5) within group (order by year) as year_median,
    percentile_cont(0.5) within group (order by pe) as pe_median,
    percentile_cont(0.5) within group (order by dividend_yield) as yield_median,
    max(as_of) as as_of
  from world_stocks where home
  group by sector;
grant select on world_breadth, world_sector_breadth to anon, authenticated;
