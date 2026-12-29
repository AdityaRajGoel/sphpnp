-- Where a company in the IPO pipeline already appears on this site: its share page once it is listed, its page
-- among unlisted companies, and the listed company that names it as part of its group. Filled by
-- sync-ipo-pipeline after each rebuild, which writes the other columns.
alter table public.ipo_pipeline
  add column if not exists symbol text,
  -- [{"kind":"unlisted","path":"/unlisted-space/..."}, {"kind":"group","symbol":"COALINDIA","company":"Coal India Limited","role":"subsidiary"}]
  add column if not exists links jsonb not null default '[]'::jsonb;

-- Whole names only: "Muthoot Fincorp Limited" and "MUTHOOT FINCORP LTD." are one, "Muthoot Finance" is another.
create or replace function public.company_match_key(p_name text)
returns text language sql immutable parallel safe set search_path = public as $$
  select regexp_replace(regexp_replace(replace(lower(coalesce(p_name, '')), '&', ' and '), '\m(limited|ltd|private|pvt|the)\M', '', 'g'), '[^a-z0-9]+', '', 'g')
$$;

create or replace function public.refresh_ipo_pipeline_links()
returns integer language plpgsql security definer set search_path = public as $$
declare v_count integer;
begin
  -- Each list is read and keyed once, then joined: looked up per company, this took half a minute.
  with company as materialized (
    select key, company_match_key(name) as k from ipo_pipeline
  ), listed as materialized (
    select distinct on (k) k, symbol, listing_date from (select company_match_key(name) as k, symbol, listing_date from nse_securities) n
    order by k, listing_date desc nulls last, symbol
  ), unlisted as materialized (
    select k, jsonb_build_array(jsonb_build_object('kind', 'unlisted', 'path', min(path))) as link
    from (select company_match_key(name) as k, path from site_index where kind = 'unlisted') u group by k
  ), latest as materialized (
    select distinct on (symbol) symbol, data->'group' as members from stock_filing_facts where kind = 'related_parties' order by symbol, period_end desc
  ), member as materialized (
    select l.symbol, company_match_key(g->>'name') as k, min(g->>'role') as role
    from latest l cross join lateral jsonb_array_elements(case when jsonb_typeof(l.members) = 'array' then l.members else '[]'::jsonb end) g
    where g->>'role' in ('subsidiary', 'associate', 'joint venture', 'parent') group by 1, 2
  ), grouped as materialized (
    -- A group company as the listed one filed it, with the role it filed.
    select c.key, jsonb_agg(jsonb_build_object('kind', 'group', 'symbol', m.symbol, 'company', s.name, 'role', m.role) order by m.symbol) as links
    from company c join member m on m.k = c.k join nse_securities s on s.symbol = m.symbol
    where company_match_key(s.name) <> c.k group by c.key
  ), found as (
    select c.key, l.symbol, l.listing_date,
      coalesce(case when l.symbol is null then u.link end, '[]'::jsonb) || coalesce(g.links, '[]'::jsonb) as links
    from company c left join listed l on l.k = c.k and c.k <> '' left join unlisted u on u.k = c.k and c.k <> '' left join grouped g on g.key = c.key
  )
  update ipo_pipeline p set symbol = f.symbol, links = f.links,
    -- Listed since it filed: the issue is over, even when no page for it was ever made here.
    stage = case when f.listing_date >= p.first_filed_on then 'launched' else p.stage end
  from found f where f.key = p.key;
  get diagnostics v_count = row_count;
  return v_count;
end $$;

revoke all on function public.refresh_ipo_pipeline_links() from public, anon, authenticated;
grant execute on function public.refresh_ipo_pipeline_links() to service_role;

select public.refresh_ipo_pipeline_links();
