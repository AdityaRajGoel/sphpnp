-- Two things found in the check of 1 Jan 2027.
--
-- 1. stock_lite_metrics opened every company's whole screener.in record to read three numbers
--    from it, and took 1.2 s on average (2.9 s at worst, with visitors cut off at 3 s). The three
--    are now columns kept in step by the database itself.
alter table public.stock_profiles
  add column if not exists screener_market_cap numeric generated always as (nullif(screener -> 'top_ratios' ->> 'market_cap', '')::numeric) stored,
  add column if not exists screener_price      numeric generated always as (nullif(screener -> 'top_ratios' ->> 'price', '')::numeric) stored,
  add column if not exists screener_pe         numeric generated always as (nullif(screener -> 'top_ratios' ->> 'pe', '')::numeric) stored;

-- The same columns and the same rule as in 20261225160000.
create or replace view public.stock_lite_metrics with (security_invoker = true) as
select
  b.symbol,
  b.series,
  b.trade_date,
  b.close,
  b.prev_close,
  case when b.prev_close > 0 then round((b.close / b.prev_close - 1) * 100, 2) end as change_pct,
  b.ttl_trd_qty as volume,
  b.deliv_per,
  case when w.high_52 is not null then greatest(w.high_52, b.close) end as high_52,
  case when w.low_52  is not null then least(w.low_52, b.close)     end as low_52,
  w.effective_date             as range_as_of,
  case when p.screener_market_cap > 0 and p.screener_price > 0 and b.close / p.screener_price between 0.7 and 1.5
       then round(p.screener_market_cap * b.close / p.screener_price, 2) end as market_cap_cr,
  case when p.screener_pe > 0 and p.screener_price > 0 and b.close / p.screener_price between 0.7 and 1.5
       then round(p.screener_pe * b.close / p.screener_price, 2) end as pe,
  p.screener_fetched_at        as fundamentals_as_of
from public.bhavcopy_eod b
left join public.nse_52wk w on w.symbol = b.symbol and w.series = b.series
left join public.stock_profiles p on p.symbol = b.symbol;

-- 2. Amounts companies typed in rupees into a box marked crore, each read against its own filing.
--    New filings go through dealRupees and targetFigures in company-event-text.ts.
update public.company_events set amount = 100000
  where kind = 'new_company' and amount = 1000000000000 and symbol in ('JLHL', 'TALBROAUTO', 'SGFIN');
update public.company_events set amount = null
  where (symbol, kind, amount) in (('SHADOWFAX', 'acquisition', 4500000000000), ('TITAN', 'acquisition', 3389500000000),
    ('MEESHO', 'acquisition', 1000000000000), ('TVSMOTOR', 'acquisition', 250000000000), ('DYNAMATECH', 'sale', 39950000000));
update public.company_events set extra = extra - 'target_turnover' - 'target_profit' - 'target_net_worth'
  where (symbol = 'MEESHO' and (extra ->> 'target_profit')::numeric < -1e12)
     or (symbol in ('KIMS', 'SHRIPISTON', 'GPECO', 'LEMERITE') and abs((extra ->> 'target_net_worth')::numeric) >= 1e11);

-- NSE printed this ex-date as 20-Sep-0024; the sync now reads the year as 2024.
update public.fundamentals_corporate_actions a set ex_date = '2024-09-20'
  where a.symbol = 'COASTCORP' and a.ex_date = '0024-09-20'
    and not exists (select 1 from public.fundamentals_corporate_actions b
      where b.symbol = a.symbol and b.ex_date = '2024-09-20' and b.action_type = a.action_type and b.description is not distinct from a.description);
delete from public.fundamentals_corporate_actions where symbol = 'COASTCORP' and ex_date = '0024-09-20';
