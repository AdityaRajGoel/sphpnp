-- The latest session's traded value against the stock's own average over the 20 sessions before it.
-- NSE's volume-gainers list cannot answer this: its one-week average counts the day itself, so its ratio
-- never passes 5 however much is traded. Rupees rather than shares, because a split multiplies the shares.
create or replace view traded_value_ratios with (security_invoker = true) as
  with days as (
    select trade_date, row_number() over (order by trade_date desc) as n
    from (select trade_date from market_breadth_daily order by trade_date desc limit 21) d
  ), traded as (
    -- A stock can move between the EQ and BE series, and then has a row in each.
    select e.symbol, e.trade_date, d.n, sum(e.turnover_lacs) / 100 as value_cr
    from eq_eod e join days d on d.trade_date = e.trade_date
    where e.exchange = 'NSE' and e.series in ('EQ', 'BE') and e.trade_date >= (select min(trade_date) from days)
    group by e.symbol, e.trade_date, d.n
  ), compared as (
    select symbol, max(trade_date) filter (where n = 1) as trade_date, max(value_cr) filter (where n = 1) as value_cr,
      avg(value_cr) filter (where n > 1) as average_cr, count(*) filter (where n > 1) as sessions
    from traded group by symbol
  )
  select c.symbol, s.name, c.trade_date, round(c.value_cr, 2) as value_cr, round(c.average_cr, 4) as average_cr, round(c.value_cr / c.average_cr, 1) as times
  -- nse_securities holds companies only: ETFs trade in the same series and would be listed as stocks.
  from compared c join nse_securities s on s.symbol = c.symbol
  -- Fewer than 15 sessions is a new listing or a stock that hardly trades: no average to speak of.
  where c.trade_date is not null and c.sessions >= 15 and c.average_cr > 0;
revoke all on traded_value_ratios from anon, authenticated;
grant select on traded_value_ratios to anon, authenticated;
