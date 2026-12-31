-- How many quarter ends in a row the promoter, FII or DII holding of each NSE company rose, or fell.
-- Read by /screens and the stock page.
-- The rule: only quarter ends count (a filing made in between is passed over); each step compares a
-- quarter end with the one just before it, so a gap (half-yearly filers) ends the run; a change under
-- 0.05 of a point is neither a rise nor a fall and ends the run; the latest quarter end must be less
-- than about four months old.
create or replace view holding_streaks with (security_invoker = true) as
  -- "not materialized": a share page asks for one symbol, and the filter then reaches the profile table.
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
  ), latest as not materialized (
    select symbol, company_name, category, day as quarter_end, pct as to_pct, move from steps
    where n = 1 and move <> 0 and day > current_date - 140
  ), runs as (
    -- The oldest point of a series has no step, so every series has a row that stops the run.
    select l.symbol, l.category, (min(s.n) - 1)::int as quarters
    from latest l join steps s on s.symbol = l.symbol and s.category = l.category and s.move <> l.move
    group by l.symbol, l.category
  )
  select l.symbol, l.company_name, l.category, case when l.move = 1 then 'up' else 'down' end as direction, r.quarters,
    s.pct as from_pct, s.day as from_date, l.to_pct, l.quarter_end, round(l.to_pct - s.pct, 2) as change
  from latest l
  join runs r on r.symbol = l.symbol and r.category = l.category
  join steps s on s.symbol = l.symbol and s.category = l.category and s.n = r.quarters + 1;
revoke all on holding_streaks from anon, authenticated;
grant select on holding_streaks to anon, authenticated;
