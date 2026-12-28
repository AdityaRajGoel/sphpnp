-- What companies' annual reports say about business abroad and large customers: foreign exchange earned
-- and spent, sales by region, how many customers bring a tenth of sales, and spending on research.
-- Read on a GitHub machine by scripts/annual-reports.mts, stored by sync-annual-reports, which checks
-- every figure again. All money is in rupees; a pair is [this year, the year before].
create table if not exists annual_report_facts (
  symbol        text primary key,
  -- Years are named by the one they end in: 2026 for April 2025 to March 2026.
  fiscal_year   int check (fiscal_year between 2015 and 2100),
  document_url  text check (document_url like 'https://%'),
  -- { earned: [now, before] | null, spent: ... }: always the parent company alone, by law
  foreign_exchange jsonb,
  -- { rows: [{ name, now, before }], total: [now, before] }
  regions       jsonb,
  -- { count, said }
  customers     jsonb,
  research      jsonb,
  -- The last report tried, whatever came of it, so that it is not downloaded again.
  tried_url     text not null,
  read_at       timestamptz,
  tried_at      timestamptz not null default now()
);
alter table annual_report_facts enable row level security;
drop policy if exists "Public can view annual report facts" on annual_report_facts;
create policy "Public can view annual report facts" on annual_report_facts for select using (true);
revoke all on annual_report_facts from anon, authenticated;
grant select on annual_report_facts to anon, authenticated;

-- The reports still to be read, largest companies first, with the sales of the report's own year to check
-- them against. The links are the ones the stock page lists; only BSE's copies are taken. With p_again the
-- reports already read come too, oldest reading first.
create or replace function annual_reports_due(p_limit int, p_again boolean default false)
returns table (symbol text, fiscal_year int, url text, sales_cr numeric)
language sql stable security definer set search_path = public as $$
  with latest as (
    select p.symbol, d.doc ->> 'url' as url,
           substring(d.doc ->> 'title' from '20[0-9]{2}')::int as fiscal_year,
           nullif(p.screener -> 'top_ratios' ->> 'market_cap', '')::numeric as mcap
    from stock_profiles p
    cross join lateral (
      select e.doc from jsonb_array_elements(p.screener -> 'documents' -> 'annual_reports') with ordinality e(doc, n) order by e.n limit 1
    ) d
    where jsonb_typeof(p.screener -> 'documents' -> 'annual_reports') = 'array'
  )
  select l.symbol, l.fiscal_year, l.url, sales.cr
  from latest l
  left join annual_report_facts f on f.symbol = l.symbol
  left join lateral (
    select nullif(r.value -> 'values' ->> (y.i - 1), '')::numeric as cr
    from stock_statements s
    cross join lateral (
      select max(k) as i from generate_subscripts(s.periods, 1) k
      where s.period_ends[k] between make_date(l.fiscal_year - 1, 7, 1) and make_date(l.fiscal_year, 12, 31)
    ) y
    cross join lateral jsonb_array_elements(s.rows) r(value)
    where s.symbol = l.symbol and s.statement = 'yoy_results' and r.value ->> 'label' in ('Sales', 'Revenue') and y.i is not null
    limit 1
  ) sales on true
  where l.url like 'https://www.bseindia.com/%.pdf' and l.fiscal_year is not null
    and (p_again or f.symbol is null or f.tried_url is distinct from l.url)
  order by (f.symbol is null) desc, case when p_again then f.tried_at end, l.mcap desc nulls last, l.symbol
  limit least(greatest(p_limit, 1), 500);
$$;
revoke all on function annual_reports_due(int, boolean) from public, anon, authenticated;
grant execute on function annual_reports_due(int, boolean) to service_role;
