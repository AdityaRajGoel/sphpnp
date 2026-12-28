-- One page per ETF (/etfs/<symbol>), and returns that survive a unit split.

-- NSE's list of ETFs: what each follows, and the ISIN that ties it to AMFI's record. The board (nse_etfs) has neither.
create table if not exists nse_etf_list (
  symbol      text primary key,
  isin        text not null unique,
  underlying  text,
  kind        text check (kind in ('equity', 'debt', 'commodity', 'overseas', 'hybrid')),
  tracks      text,
  listed_on   date,
  face_value  numeric,
  updated_at  timestamptz not null default now()
);
create index if not exists nse_etf_list_tracks_idx on nse_etf_list (tracks);
alter table nse_etf_list enable row level security;
drop policy if exists "Public can view the ETF list" on nse_etf_list;
create policy "Public can view the ETF list" on nse_etf_list for select using (true);
revoke insert, update, delete, truncate on nse_etf_list from anon, authenticated;

-- The exchange symbol of a scheme that is an ETF: its page is the listing's, not a second one of its own.
alter table public.mf_schemes add column if not exists nse_symbol text;
create index if not exists mf_schemes_nse_symbol_idx on public.mf_schemes (nse_symbol) where nse_symbol is not null;

-- A merged fund leaves a NAV of nothing behind, which showed as a loss of 100%.
delete from public.mf_schemes where nav <= 0;

-- Units split ten, a hundred or a thousand to one between two look-back NAVs: the power of ten, 0 for no split.
-- Gold and silver ETFs have more than doubled in two years, so a split leaves the older NAV as little as three
-- times the newer one. No fund here has lost two thirds of its value between two of these dates.
create or replace function public.mf_split_power(p_ratio numeric) returns int
language sql immutable as $$
  select coalesce((select p from unnest(array[1, 2, 3, -1, -2, -3]) p
                   where p_ratio / power(10::numeric, p) >= 0.3 and p_ratio / power(10::numeric, p) < 1.3 limit 1), 0)
$$;

-- After every load: puts the look-back NAVs in today's units (running it twice changes nothing), and marks the ETFs.
create or replace function public.mf_tidy() returns integer
language plpgsql security definer set search_path = public as $$
declare
  n integer;
begin
  with raw as (
    select s.scheme_code, s.nav, v.ord, v.val
    from mf_schemes s
    cross join lateral (values (1, s.nav_1m), (2, s.nav_3m), (3, s.nav_6m), (4, s.nav_1y), (5, s.nav_3y), (6, s.nav_5y)) v(ord, val)
    where s.nav > 0 and v.val > 0
  ), steps as (
    select scheme_code, ord, val, mf_split_power(val / lag(val, 1, nav) over (partition by scheme_code order by ord)) as p from raw
  ), units as (
    select scheme_code, ord, val, sum(p) over (partition by scheme_code order by ord) as p from steps
  ), fixed as (
    select scheme_code,
      max(val / power(10::numeric, p)) filter (where ord = 1) as nav_1m, max(val / power(10::numeric, p)) filter (where ord = 2) as nav_3m,
      max(val / power(10::numeric, p)) filter (where ord = 3) as nav_6m, max(val / power(10::numeric, p)) filter (where ord = 4) as nav_1y,
      max(val / power(10::numeric, p)) filter (where ord = 5) as nav_3y, max(val / power(10::numeric, p)) filter (where ord = 6) as nav_5y
    from units group by scheme_code having bool_or(p <> 0)
  )
  update mf_schemes s
  set nav_1m = f.nav_1m, nav_3m = f.nav_3m, nav_6m = f.nav_6m, nav_1y = f.nav_1y, nav_3y = f.nav_3y, nav_5y = f.nav_5y
  from fixed f where f.scheme_code = s.scheme_code;
  get diagnostics n = row_count;

  update mf_schemes s set nse_symbol = l.symbol
  from nse_etf_list l join nse_etfs e on e.symbol = l.symbol
  where l.isin = s.isin and s.nse_symbol is distinct from l.symbol;
  -- An ETF that left the exchange goes back to being a fund with a page of its own.
  update mf_schemes s set nse_symbol = null
  where s.nse_symbol is not null
    and not exists (select 1 from nse_etf_list l join nse_etfs e on e.symbol = l.symbol where l.symbol = s.nse_symbol and l.isin = s.isin);
  return n;
end;
$$;
revoke all on function public.mf_tidy() from public, anon, authenticated;
grant execute on function public.mf_tidy() to service_role;

-- One row per ETF: the exchange's price beside the fund's own NAV and returns.
create or replace view etf_overview with (security_invoker = true) as
select e.symbol, m.scheme_name as name, m.amc, l.isin, l.kind, l.tracks, coalesce(l.underlying, e.underlying) as underlying, l.listed_on, l.face_value,
  e.price, e.change_pct, e.nav, e.nav_date, e.premium_pct, e.volume, e.value, e.week52_high, e.week52_low, e.as_of,
  m.scheme_code, m.nav as fund_nav, m.nav_date as fund_nav_date, m.ret_1m, m.ret_3m, m.ret_6m, m.ret_1y, m.ret_3y, m.ret_5y
from nse_etfs e
left join nse_etf_list l on l.symbol = e.symbol
left join mf_schemes m on m.nse_symbol = e.symbol;
grant select on etf_overview to anon, authenticated;
