-- Two runs counted from the published statements, for /screens.

-- Quarters in a row (newest first) in which sales and net profit were both higher than in the same quarter
-- a year before, with a profit and at least ₹1 crore of sales. Banks and lenders report revenue.
-- Both quarters must be on one basis: "(S)" marks a standalone column in a consolidated table.
-- Only runs of four or more, ending at a quarter less than about four months old.
create or replace view results_up_runs with (security_invoker = true) as
  with series as (
    select s.symbol, p.day, coalesce(s.periods[p.i] like '%(S)', false) as alone, s_row.sales, p_row.profit
    from stock_statements s
    cross join lateral unnest(s.period_ends) with ordinality p(day, i)
    cross join lateral (
      select case when jsonb_typeof(r -> 'values' -> (p.i::int - 1)) = 'number' then (r -> 'values' ->> (p.i::int - 1))::numeric end as sales
      from jsonb_array_elements(s.rows) r where lower(r ->> 'label') in ('sales', 'revenue') limit 1
    ) s_row
    cross join lateral (
      select case when jsonb_typeof(r -> 'values' -> (p.i::int - 1)) = 'number' then (r -> 'values' ->> (p.i::int - 1))::numeric end as profit
      from jsonb_array_elements(s.rows) r where lower(r ->> 'label') = 'net profit' limit 1
    ) p_row
    where s.statement = 'quarter_results' and p.day is not null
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

-- Financial years in a row (newest first) with a dividend payout above zero. Only runs of ten or more,
-- ending at a year less than about 18 months old. A year of loss with a dividend shows a payout below
-- zero and ends the run here.
create or replace view dividend_year_runs with (security_invoker = true) as
  with series as (
    select s.symbol, p.day, d.payout
    from stock_statements s
    cross join lateral unnest(s.period_ends) with ordinality p(day, i)
    cross join lateral (
      select case when jsonb_typeof(r -> 'values' -> (p.i::int - 1)) = 'number' then (r -> 'values' ->> (p.i::int - 1))::numeric end as payout
      from jsonb_array_elements(s.rows) r where lower(r ->> 'label') = 'dividend payout %' limit 1
    ) d
    where s.statement = 'yoy_results' and p.day is not null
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
