-- stock_lite_metrics carries market cap and P/E from the last screener.in visit to today's
-- close. Across a bonus or split that is wrong until the next visit: Shivalik Bimetal showed
-- a third of its market cap after its 2:1 bonus on 24 Dec 2026. When the close has moved
-- further from that visit's price than trading explains, both are now left blank. On
-- 25 Dec 2026 that was one stock of 2,075.
create or replace view stock_lite_metrics with (security_invoker = true) as
select
  b.symbol,
  b.series,
  b.trade_date,
  b.close,
  b.prev_close,
  case when b.prev_close > 0 then round((b.close / b.prev_close - 1) * 100, 2) end as change_pct,
  b.ttl_trd_qty as volume,
  b.deliv_per,
  -- Blank when NSE's report has no row: greatest()/least() skip nulls and would
  -- otherwise report the close itself as both ends of the range.
  case when w.high_52 is not null then greatest(w.high_52, b.close) end as high_52,
  case when w.low_52  is not null then least(w.low_52, b.close)     end as low_52,
  w.effective_date             as range_as_of,
  case when r.mcap > 0 and r.price > 0 and b.close / r.price between 0.7 and 1.5
       then round(r.mcap * b.close / r.price, 2) end as market_cap_cr,
  case when r.pe   > 0 and r.price > 0 and b.close / r.price between 0.7 and 1.5
       then round(r.pe   * b.close / r.price, 2) end as pe,
  p.screener_fetched_at        as fundamentals_as_of
from bhavcopy_eod b
left join nse_52wk w on w.symbol = b.symbol and w.series = b.series
left join stock_profiles p on p.symbol = b.symbol
left join lateral (
  select
    nullif(p.screener -> 'top_ratios' ->> 'market_cap', '')::numeric as mcap,
    nullif(p.screener -> 'top_ratios' ->> 'price', '')::numeric      as price,
    nullif(p.screener -> 'top_ratios' ->> 'pe', '')::numeric         as pe
) r on true;
