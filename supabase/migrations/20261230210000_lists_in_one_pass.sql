-- The same rows as before, read in one pass. A visitor's query stops at three seconds: on 30 Dec 2026
-- holding_streaks took 2.3 on a quiet server because the filings were unpacked four times over, and
-- the other two looked through each statement once for every period.

-- The rule is in 20261230160000_holding_streaks.sql.
create or replace view holding_streaks with (security_invoker = true) as
  with points as not materialized (
    select p.symbol, n.name as company_name, h.holder ->> 'category' as category, q.day, q.pct
    from stock_profiles p
    join nse_securities n on n.symbol = p.symbol
    cross join lateral jsonb_array_elements(case when jsonb_typeof(p.shareholding) = 'array' then p.shareholding else '[]'::jsonb end) h(holder)
    cross join lateral (select (x ->> 'date')::date as day, (x ->> 'pct')::numeric as pct from jsonb_array_elements(h.holder -> 'points') x) q
    where h.holder ->> 'category' in ('Promoter', 'FII', 'DII') and q.pct is not null
      and q.day = (date_trunc('quarter', q.day::timestamp) + interval '3 months - 1 day')::date
  ), steps as not materialized (
    select symbol, company_name, category, day, pct, row_number() over w as n,
      case when lead(day) over w = (date_trunc('quarter', day::timestamp) - interval '1 day')::date and abs(pct - lead(pct) over w) >= 0.05
        then sign(pct - lead(pct) over w)::int else 0 end as move
    from points
    window w as (partition by symbol, category order by day desc)
  ), beside_latest as not materialized (
    select *, first_value(move) over w as latest_move, first_value(day) over w as quarter_end, first_value(pct) over w as to_pct
    from steps
    window w as (partition by symbol, category order by n)
  )
  -- The first row that does not repeat the latest move is the quarter end the run started from. The
  -- oldest point has no step, so every series has such a row.
  select distinct on (symbol, category) symbol, company_name, category, case when latest_move = 1 then 'up' else 'down' end as direction,
    (n - 1)::int as quarters, pct as from_pct, day as from_date, to_pct, quarter_end, round(to_pct - pct, 2) as change
  from beside_latest
  where latest_move <> 0 and quarter_end > current_date - 140 and move <> latest_move
  order by symbol, category, n;
revoke all on holding_streaks from anon, authenticated;
grant select on holding_streaks to anon, authenticated;

-- The rules are in 20261230180000_results_and_dividend_runs.sql.
create or replace view results_up_runs with (security_invoker = true) as
  with series as (
    select s.symbol, p.day, coalesce(s.periods[p.i] like '%(S)', false) as alone,
      case when jsonb_typeof(v.sales -> (p.i::int - 1)) = 'number' then (v.sales ->> (p.i::int - 1))::numeric end as sales,
      case when jsonb_typeof(v.profit -> (p.i::int - 1)) = 'number' then (v.profit ->> (p.i::int - 1))::numeric end as profit
    from stock_statements s
    -- The two rows of a statement are found once, not once for every quarter.
    cross join lateral (
      select (array_agg(r -> 'values' order by o) filter (where lower(r ->> 'label') in ('sales', 'revenue')))[1] as sales,
        (array_agg(r -> 'values' order by o) filter (where lower(r ->> 'label') = 'net profit'))[1] as profit
      from jsonb_array_elements(s.rows) with ordinality e(r, o)
    ) v
    cross join lateral unnest(s.period_ends) with ordinality p(day, i)
    where s.statement = 'quarter_results' and p.day is not null and v.sales is not null and v.profit is not null
  ), compared as (
    select c.symbol, c.day, c.sales, c.profit, y.sales as sales_before, y.profit as profit_before, c.alone = y.alone as same_basis,
      row_number() over (partition by c.symbol order by c.day desc) as n,
      max(c.day) over (partition by c.symbol) as newest
    from series c left join series y on y.symbol = c.symbol and y.day = ((c.day + 1) - interval '1 year')::date - 1
  ), marked as (
    select *, coalesce(same_basis and sales > sales_before and sales >= 1 and profit > profit_before and profit > 0
      and day = ((newest + 1) - make_interval(months => 3 * (n::int - 1)))::date - 1, false) as good
    from compared
  ), runs as (
    select symbol, coalesce(min(n) filter (where not good) - 1, count(*))::int as quarters from marked group by symbol
  )
  select m.symbol, n.name as company_name, r.quarters, m.day as quarter_end, m.sales, m.sales_before, m.profit, m.profit_before
  from runs r
  join marked m on m.symbol = r.symbol and m.n = 1
  join nse_securities n on n.symbol = r.symbol
  where r.quarters >= 4 and m.day > current_date - 140;
revoke all on results_up_runs from anon, authenticated;
grant select on results_up_runs to anon, authenticated;

create or replace view dividend_year_runs with (security_invoker = true) as
  with series as (
    select s.symbol, p.day,
      case when jsonb_typeof(v.payout -> (p.i::int - 1)) = 'number' then (v.payout ->> (p.i::int - 1))::numeric end as payout
    from stock_statements s
    cross join lateral (
      select (array_agg(r -> 'values' order by o) filter (where lower(r ->> 'label') = 'dividend payout %'))[1] as payout
      from jsonb_array_elements(s.rows) with ordinality e(r, o)
    ) v
    cross join lateral unnest(s.period_ends) with ordinality p(day, i)
    where s.statement = 'yoy_results' and p.day is not null and v.payout is not null
  ), ordered as (
    select symbol, day, payout, row_number() over (partition by symbol order by day desc) as n, max(day) over (partition by symbol) as newest
    from series
  ), marked as (
    select *, coalesce(payout > 0 and day = ((newest + 1) - make_interval(years => n::int - 1))::date - 1, false) as good from ordered
  ), runs as (
    select symbol, coalesce(min(n) filter (where not good) - 1, count(*))::int as years from marked group by symbol
  )
  select m.symbol, n.name as company_name, r.years, m.day as year_end, m.payout as payout_pct
  from runs r
  join marked m on m.symbol = r.symbol and m.n = 1
  join nse_securities n on n.symbol = r.symbol
  where r.years >= 10 and m.day > current_date - 550;
revoke all on dividend_year_runs from anon, authenticated;
grant select on dividend_year_runs to anon, authenticated;
