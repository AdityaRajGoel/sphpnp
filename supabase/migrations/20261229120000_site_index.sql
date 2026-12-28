-- One row for everything on the site that has a name: companies in India and abroad, funds, ETFs, indices,
-- commodities, currencies, gold bonds, IPOs and unlisted companies. The site search and Ask AI both look names up
-- here. sync-market-data rebuilds it daily (dataset "site_index", _shared/site-index.ts).
create table if not exists site_index (
  kind        text not null,
  code        text not null,
  name        text not null,
  -- The name and the code in plain lower-case words, as nameKey() writes them.
  name_key    text not null,
  code_key    text not null,
  detail      text,
  path        text not null,
  -- Only for ordering, in crore of rupees: market value where one is known.
  size        numeric,
  updated_at  timestamptz not null default now(),
  primary key (kind, code)
);
create index if not exists site_index_name_idx on site_index (name_key text_pattern_ops);
create index if not exists site_index_code_idx on site_index (code_key);
alter table site_index enable row level security;
drop policy if exists "Public can view the site index" on site_index;
create policy "Public can view the site index" on site_index for select using (true);
revoke insert, update, delete, truncate on site_index from anon, authenticated;
grant select on site_index to anon, authenticated;

-- What a reader may mean by the few words typed so far, best first: the exact code or name, one that starts so,
-- then one with a word starting with each word typed. p_query is already in nameKey() form.
create or replace function search_site(p_query text, p_per_kind int default 5)
returns table (kind text, code text, name text, detail text, path text, fit int, size numeric)
language sql stable security invoker set search_path = public as $$
  with asked as (
    select left(trim(regexp_replace(lower(coalesce(p_query, '')), '[^a-z0-9]+', ' ', 'g')), 60) as q
  ), found as (
    select s.*, case
      when s.code_key = a.q or s.name_key = a.q then 0
      when s.name_key like a.q || '%' or s.code_key like a.q || '%' then 1
      else 2 end as fit
    from site_index s, asked a
    where length(a.q) > 1 and (
      s.code_key like a.q || '%' or s.name_key like a.q || '%'
      or not exists (select 1 from unnest(string_to_array(a.q, ' ')) w where ' ' || s.name_key not like '% ' || w || '%')
    )
  ), ranked as (
    select f.*, row_number() over (partition by f.kind order by f.fit, f.size desc nulls last, length(f.name), f.name) as place from found f
  )
  select r.kind, r.code, r.name, r.detail, r.path, r.fit, r.size from ranked r
  where r.place <= least(greatest(p_per_kind, 1), 20)
  order by r.fit, r.size desc nulls last, r.name;
$$;

-- The names a question may contain: for each run of words, what is called exactly that, or starts with it.
create or replace function match_site_names(p_terms text[])
returns table (term text, kind text, code text, name text, detail text, path text, fit int, size numeric)
language sql stable security invoker set search_path = public as $$
  select t.term, m.kind, m.code, m.name, m.detail, m.path, m.fit, m.size
  from (select distinct left(x, 80) as term from unnest(p_terms[1:80]) x where length(x) > 1) t
  cross join lateral (
    select s.*, case when s.code_key = t.term then 0 when s.name_key = t.term then 1 else 2 end as fit
    from site_index s
    where s.code_key = t.term or s.name_key = t.term or s.name_key like replace(t.term, '_', '') || ' %'
    order by fit, s.size desc nulls last, length(s.name)
    limit 6
  ) m;
$$;

revoke all on function search_site(text, int), match_site_names(text[]) from public;
grant execute on function search_site(text, int) to anon, authenticated, service_role;
grant execute on function match_site_names(text[]) to service_role;
