-- "The results season, added up": each quarter's sales and net profit, set against the SAME
-- companies a year earlier, by the site's sector. Figures are in crore, as stock_statements holds them.
--
-- Rules (src/lib/results-season.ts words them for readers; change both together):
--  * only shares that traded in the last 30 days, and only three-month columns: a company that
--    reports each half year is not in the totals;
--  * a company is expected when it has the quarter a year earlier, and filed when it has this one;
--  * both columns must be on one basis ("(S)" marks a standalone column in a consolidated table);
--  * sales more than four times, or under a quarter of, a year earlier are left out (mergers, demergers);
--  * a lender (screener layout with "Financing Profit") reports interest income, not sales, and is
--    added up on its own row.
create or replace view results_season with (security_invoker = true) as
with grid as (
  select s.symbol, s.periods, s.period_ends, s.fetched_at, r.lender, r.sales, r.profit
  from stock_statements s
  cross join lateral (
    select bool_or(x ->> 'label' = 'Financing Profit') as lender,
      (jsonb_agg(x -> 'values') filter (where x ->> 'label' in ('Sales', 'Revenue'))) -> 0 as sales,
      (jsonb_agg(x -> 'values') filter (where x ->> 'label' = 'Net Profit')) -> 0 as profit
    from jsonb_array_elements(s.rows) x
  ) r
  where s.statement = 'quarter_results'
    and exists (select 1 from stock_lite_metrics m where m.symbol = s.symbol and m.trade_date > current_date - 30)
), cols as (
  select g.symbol, coalesce(g.lender, false) as lender, g.fetched_at, p.day as period_end,
    coalesce(p.label like '%(S)', false) as alone,
    case when jsonb_typeof(g.sales -> (p.n::int - 1)) = 'number' then (g.sales ->> (p.n::int - 1))::numeric end as sales,
    case when jsonb_typeof(g.profit -> (p.n::int - 1)) = 'number' then (g.profit ->> (p.n::int - 1))::numeric end as profit,
    -- Three months after the column before it, or, for the first column, before the column after it.
    coalesce(p.day - lag(p.day) over w, lead(p.day) over w - p.day) between 85 and 95 as quarterly
  from grid g
  cross join lateral unnest(g.period_ends, g.periods) with ordinality p(day, label, n)
  where p.day is not null
  window w as (partition by g.symbol order by p.day)
), pairs as (
  select b.symbol, b.lender, (b.period_end + interval '1 year')::date as quarter,
    c.symbol is not null as filed, c.fetched_at,
    c.sales as sales_now, b.sales as sales_before, c.profit as profit_now, b.profit as profit_before,
    coalesce(c.alone = b.alone and c.sales is not null and c.profit is not null, false) as same,
    coalesce(c.sales > 4 * b.sales or b.sales > 4 * c.sales, false) as jumped
  from cols b
  left join cols c on c.symbol = b.symbol and c.quarterly and c.period_end = (b.period_end + interval '1 year')::date
  where b.quarterly and b.sales is not null and b.profit is not null
    and extract(month from b.period_end) in (3, 6, 9, 12)
    and (b.period_end + interval '1 year')::date < (now() at time zone 'Asia/Kolkata')::date
)
select p.quarter, case when s.sector is null or s.sector = 'General' then '' else s.sector end as sector, p.lender,
  count(*)::int as expected,
  count(*) filter (where p.filed)::int as filed,
  count(*) filter (where p.same and not p.jumped)::int as compared,
  count(*) filter (where p.same and p.jumped)::int as jumped,
  sum(p.sales_now) filter (where p.same and not p.jumped) as sales_now,
  sum(p.sales_before) filter (where p.same and not p.jumped) as sales_before,
  sum(p.profit_now) filter (where p.same and not p.jumped) as profit_now,
  sum(p.profit_before) filter (where p.same and not p.jumped) as profit_before,
  count(*) filter (where p.same and not p.jumped and p.profit_now > p.profit_before)::int as profit_up,
  count(*) filter (where p.same and not p.jumped and p.profit_now < p.profit_before)::int as profit_down,
  -- The one company that moved the total of net profit most, so a one-off gain is not read as the whole sector.
  (array_agg(p.symbol order by abs(p.profit_now - p.profit_before) desc, p.symbol) filter (where p.same and not p.jumped))[1] as top_symbol,
  (array_agg(p.profit_now order by abs(p.profit_now - p.profit_before) desc, p.symbol) filter (where p.same and not p.jumped))[1] as top_now,
  (array_agg(p.profit_before order by abs(p.profit_now - p.profit_before) desc, p.symbol) filter (where p.same and not p.jumped))[1] as top_before,
  max(p.fetched_at) as fetched_at
from pairs p
left join screener_stocks s on s.symbol = p.symbol
group by 1, 2, 3;

revoke all on results_season from anon, authenticated;
grant select on results_season to anon, authenticated;
