-- Each NSE stock's price change over a week, a month, three months, six months and a year, for the gainers and
-- losers lists. Worked out from the stored daily closes and kept, because reading a year of bars for 2,400
-- stocks is far past the readers' 3-second limit. Refreshed by infra/vps/jobs/sphpnp-sync.cron.
--
-- NSE's closes are not adjusted for a split or a bonus, so a close from before one is divided by its ratio. A period is left
-- empty, never guessed, when it holds something whose ratio we cannot know (a demerger, a rights issue), or an
-- overnight jump that no stored action explains. Dividends are not added back: this is the change in price.
-- The ratio rules are those of parseAdjustmentRatio in functions/_shared/price-analytics.ts.
create materialized view stock_period_returns as
with latest as (
  select max(trade_date) as day from eq_eod where exchange = 'NSE' and series = 'EQ'
), bars as (
  select e.symbol, e.trade_date, e.open, e.close, lag(e.close) over w as before, lag(e.trade_date) over w as before_day
  from eq_eod e cross join latest
  where e.exchange = 'NSE' and e.series in ('EQ', 'BE', 'BZ') and e.close > 0
    and e.trade_date >= latest.day - interval '1 year 15 days'
    -- Companies only: funds trade in the same series, and a right to buy new shares is not a share.
    and exists (select 1 from nse_securities s where s.symbol = e.symbol) and e.symbol !~ '-RE[0-9]*$'
  window w as (partition by e.symbol order by e.trade_date)
), read_actions as (
  select distinct symbol, ex_date, action_type,
    case
      when description ~* 'bonus\s*\d+\s*:\s*\d+' then
        (select (m[1]::numeric + m[2]::numeric) / nullif(m[2]::numeric, 0) from regexp_match(description, 'bonus\s*(\d+)\s*:\s*(\d+)', 'i') m)
      when description ~* 'split|sub-?division|consolidat' then
        (select m[1]::numeric / nullif(m[2]::numeric, 0) from regexp_match(description, '(?:rs\.?|re\.?|₹)\s*(\d+(?:\.\d+)?)[^\d]*?to\s*(?:rs\.?|re\.?|₹)?\s*(\d+(?:\.\d+)?)', 'i') m)
    end as ratio
  from fundamentals_corporate_actions
  where coalesce(action_type, '') || ' ' || coalesce(description, '') !~* 'dividend|meeting|agm|buy\s*-?\s*back'
), actions as (
  -- One ex-date can hold a split and a bonus: both apply.
  select symbol, ex_date, bool_or(ratio is null or ratio <= 0) as unknown, exp(sum(ln(ratio)) filter (where ratio > 0)) as ratio
  from read_actions group by symbol, ex_date
), events as (
  -- The first session on or after each ex-date: every close before it is on the old share count.
  select b.symbol, b.trade_date, bool_or(a.unknown) as unknown, sum(ln(a.ratio)) as log_ratio
  from actions a join bars b on b.symbol = a.symbol and a.ex_date > b.before_day and a.ex_date <= b.trade_date
  group by b.symbol, b.trade_date
), marked as (
  select b.symbol, b.trade_date, b.close, coalesce(e.log_ratio, 0) as log_ratio,
    coalesce(e.unknown, false)
      -- No price band lets a stock open this far from its last close, so an action is missing from our list.
      or (b.before is not null and b.open > 0 and b.open * exp(coalesce(e.log_ratio, 0)) / b.before not between 0.7 and 1.4) as broken
  from bars b left join events e on e.symbol = b.symbol and e.trade_date = b.trade_date
), running as (
  select symbol, trade_date, close, first_value(trade_date) over w as last_day, first_value(close) over w as last_close,
    -- What happened after this session, up to the latest.
    coalesce(sum(log_ratio) over (w rows between unbounded preceding and 1 preceding), 0) as later_ratio,
    coalesce(bool_or(broken) over (w rows between unbounded preceding and 1 preceding), false) as later_broken
  from marked window w as (partition by symbol order by trade_date desc)
), periods(period, span) as (
  values ('1w', interval '7 days'), ('1m', interval '1 month'), ('3m', interval '3 months'), ('6m', interval '6 months'), ('1y', interval '1 year')
), starts as (
  -- The last close on or before the day the period starts, unless the stock was not trading around then.
  select distinct on (r.symbol, p.period) r.symbol, p.period, r.last_day as trade_date, r.last_close as close, r.later_broken,
    (r.last_close * exp(r.later_ratio) / r.close - 1) * 100 as pct
  from periods p cross join latest
  join running r on r.trade_date between latest.day - p.span - interval '10 days' and latest.day - p.span and r.last_day = latest.day
  order by r.symbol, p.period, r.trade_date desc
), changes as (
  select symbol, trade_date, close, period, pct from starts where not later_broken
)
select symbol, trade_date, close,
  round(max(pct) filter (where period = '1w'), 2) as change_1w,
  round(max(pct) filter (where period = '1m'), 2) as change_1m,
  round(max(pct) filter (where period = '3m'), 2) as change_3m,
  round(max(pct) filter (where period = '6m'), 2) as change_6m,
  round(max(pct) filter (where period = '1y'), 2) as change_1y
from changes group by symbol, trade_date, close;

-- A refresh that does not block readers needs a unique key.
create unique index stock_period_returns_key on stock_period_returns (symbol);

revoke all on stock_period_returns from anon, authenticated;
grant select on stock_period_returns to anon, authenticated;
