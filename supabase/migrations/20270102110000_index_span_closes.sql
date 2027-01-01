-- Every NSE index at the end of the last finished month and 3 months to 10 years before it, one row an index, for
-- the longer-period table on /indices. Reading whole months through index_months would sort the full daily history;
-- this looks only at the seven months it needs.
create or replace view index_span_closes with (security_invoker = true) as
with wanted as (
  select n, (date_trunc('month', now() at time zone 'Asia/Kolkata') - make_interval(months => n + 1))::date as from_day,
    (date_trunc('month', now() at time zone 'Asia/Kolkata') - make_interval(months => n))::date as to_day
  from unnest(array[0, 3, 6, 12, 36, 60, 120]) as n
), closes as (
  select c.index_name, w.n, c.trade_date, c.close
  from wanted w join index_month_closes c on c.trade_date >= w.from_day and c.trade_date < w.to_day
  union all
  (select distinct on (d.index_name, w.n) d.index_name, w.n, d.trade_date, d.close
   from wanted w join index_valuation_daily d on d.trade_date >= w.from_day and d.trade_date < w.to_day and d.close > 0
   order by d.index_name, w.n, d.trade_date desc)
)
select index_name,
  max(trade_date) filter (where n = 0) as month_end,
  max(close) filter (where n = 0)   as close_0m,
  max(close) filter (where n = 3)   as close_3m,
  max(close) filter (where n = 6)   as close_6m,
  max(close) filter (where n = 12)  as close_1y,
  max(close) filter (where n = 36)  as close_3y,
  max(close) filter (where n = 60)  as close_5y,
  max(close) filter (where n = 120) as close_10y
from closes
group by index_name
having max(close) filter (where n = 0) is not null;
revoke all on index_span_closes from anon, authenticated;
grant select on index_span_closes to anon, authenticated;
