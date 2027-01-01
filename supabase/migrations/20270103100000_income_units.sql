-- Results some companies filed with NSE in the wrong unit: Coromandel's March 2026 quarter came as 60 crore of
-- sales, not 6,004, and a few more are out by exactly 100 or 1,000. screener.in's figure for the same quarter
-- shows by how much. A row is changed only when one power of ten brings its sales and its profit (or the shares
-- its profit per share implies) to that figure; one that no factor explains and that cannot be right is blanked.
-- sync-fundamentals calls this for the companies it has just read.
create or replace function public.repair_income_units(p_symbols text[] default null)
returns table (symbol text, period_end date, is_consolidated boolean, factor numeric)
language sql
volatile
security invoker
set search_path = public
as $$
  with quarters as (
    select s.symbol, e.day::date as period_end,
      max(case when r.line ->> 'label' ~* '^(sales|revenue)$' then (r.line -> 'values' ->> (e.place::int - 1))::numeric end) * 1e7 as sales,
      max(case when r.line ->> 'label' ~* '^net profit$' then (r.line -> 'values' ->> (e.place::int - 1))::numeric end) * 1e7 as profit
    from stock_statements s
    cross join lateral unnest(s.period_ends) with ordinality e(day, place)
    cross join lateral jsonb_array_elements(s.rows) r(line)
    where s.statement = 'quarter_results' and s.source = 'screener_in' and (p_symbols is null or s.symbol = any (p_symbols))
      and r.line ->> 'label' ~* '^(sales|revenue|net profit)$'
    group by 1, 2
  ), filed as (
    select f.id, f.symbol, f.period_end, f.is_consolidated, f.revenue, f.profit_after_tax as profit, q.sales as q_sales, q.profit as q_profit,
      case when f.basic_eps <> 0 then f.profit_after_tax / f.basic_eps end as shares
    from fundamentals_income f join quarters q on q.symbol = f.symbol and q.period_end = f.period_end
    where f.source = 'nse_xbrl' and f.profit_after_tax <> 0
  ), usual as (
    select f.symbol, f.is_consolidated, percentile_cont(0.5) within group (order by f.shares) as shares
    from filed f where f.shares > 0 group by 1, 2 having count(*) >= 4
  ), judged as (
    select f.*, t.factor, f.shares / nullif(u.shares, 0)::numeric as share_ratio from filed f
    left join usual u on u.symbol = f.symbol and u.is_consolidated = f.is_consolidated
    left join lateral (
      select x.factor from (values (100::numeric), (1000), (100000), (10000000), (0.01), (0.001), (0.00001), (0.0000001)) x(factor)
      where (case when f.q_sales >= 1e7 then f.revenue * x.factor / f.q_sales between 0.85 and 1.15 else coalesce(f.revenue, 0) = 0 and coalesce(f.q_sales, 0) = 0 end)
        and ((abs(f.q_profit) >= 1e7 and f.profit * x.factor / f.q_profit between 0.85 and 1.15)
          or (f.q_sales >= 1e7 and f.shares * x.factor / nullif(u.shares, 0)::numeric between 0.75 and 1.3))
      limit 1
    ) t on true
  ), wrong as (
    select j.id, j.factor from judged j
    where j.factor is not null
      -- Sales ten times the other source's alone prove nothing: it may show the company without its group (BF Utilities).
      -- With a profit per share that implies twenty times its shares, they are not this company's figures.
      or (j.q_sales is not null and j.revenue > 10 * j.q_sales + 1e9 and abs(j.profit) > 50 * greatest(abs(j.q_profit), 1e7) and j.share_ratio > 20)
  )
  update fundamentals_income f set
    revenue = f.revenue * w.factor, other_income = f.other_income * w.factor, total_income = f.total_income * w.factor,
    total_expenses = f.total_expenses * w.factor, profit_before_tax = f.profit_before_tax * w.factor, profit_after_tax = f.profit_after_tax * w.factor
  from wrong w where f.id = w.id
  returning f.symbol, f.period_end, f.is_consolidated, w.factor;
$$;

revoke all on function public.repair_income_units(text[]) from public, anon, authenticated;
grant execute on function public.repair_income_units(text[]) to service_role;

select count(*) from public.repair_income_units();
