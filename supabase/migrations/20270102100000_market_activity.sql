-- NSE's cash market, one row a session from January 2016: value and number of trades and the total market value of
-- its companies, as NSE states them in its daily market activity file. Our own eq_eod cannot give this: before
-- January 2026 it holds about 700 of NSE's 2,900 stocks. Filled by sync-market-data, dataset "market_activity".
create table if not exists market_activity_daily (
  trade_date    date primary key,
  value_cr      numeric not null check (value_cr > 0),
  quantity_lakh numeric,
  trades        bigint,
  market_cap_cr numeric
);
alter table market_activity_daily enable row level security;
drop policy if exists "Public can view market activity" on market_activity_daily;
create policy "Public can view market activity" on market_activity_daily for select using (true);
revoke all on market_activity_daily from anon, authenticated;
grant select on market_activity_daily to anon, authenticated;
create index if not exists market_activity_daily_value on market_activity_daily (value_cr desc);

-- One row a month for the charts: sums, so that a year can be added up from its months, and the last session's market value.
create or replace view market_activity_months with (security_invoker = true) as
select date_trunc('month', trade_date::timestamp)::date as month,
  count(*)::int as sessions,
  sum(value_cr) as value_cr,
  sum(trades)::bigint as trades,
  max(trade_date) as last_date,
  (array_agg(market_cap_cr order by trade_date desc) filter (where market_cap_cr is not null))[1] as market_cap_cr
from market_activity_daily
group by 1;
revoke all on market_activity_months from anon, authenticated;
grant select on market_activity_months to anon, authenticated;
