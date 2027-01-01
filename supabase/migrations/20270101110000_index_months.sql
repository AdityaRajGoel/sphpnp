-- The month-end close of every NSE index from December 2015, for the month-by-month tables and the returns by
-- year. index_valuation_daily starts in September 2024; the years before it are kept as month ends only, 12 rows
-- a year for each index instead of 250. Filled once by sync-market-data, dataset "index_months".
create table if not exists index_month_closes (
  index_name text not null,
  trade_date date not null,
  close      numeric not null check (close > 0),
  primary key (index_name, trade_date)
);
alter table index_month_closes enable row level security;
drop policy if exists "Public can view index month closes" on index_month_closes;
create policy "Public can view index month closes" on index_month_closes for select using (true);
revoke all on index_month_closes from anon, authenticated;
grant select on index_month_closes to anon, authenticated;

-- Both halves as one series. The last row of the running month is its latest close.
create or replace view index_months with (security_invoker = true) as
  select index_name, trade_date, close from index_month_closes
  union all
  (select distinct on (index_name, date_trunc('month', trade_date::timestamp)) index_name, trade_date, close
   from index_valuation_daily where close > 0
   order by index_name, date_trunc('month', trade_date::timestamp), trade_date desc);
revoke all on index_months from anon, authenticated;
grant select on index_months to anon, authenticated;
