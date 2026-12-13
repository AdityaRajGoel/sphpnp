-- National Pension System schemes and their daily NAVs, from NPS Trust's own
-- daily file (npstrust.org.in/nav-report-excel). sync-nps writes both tables;
-- /nps reads nps_scheme_returns.
--
-- The file carries only the latest NAV date, so history builds from the first
-- run: a return over a period appears once the table holds a NAV from that far
-- back, and stays null until then rather than being estimated.

create table if not exists public.nps_schemes (
  scheme_id text primary key,
  scheme_name text not null,
  pfm text not null,
  pfm_short text not null,
  scheme_group text not null,
  asset_class text check (asset_class in ('E', 'C', 'G', 'A')),
  plan text not null check (plan in ('regular', 'direct', 'gs')),
  updated_at timestamptz not null default now()
);

create table if not exists public.nps_navs (
  scheme_id text not null references public.nps_schemes (scheme_id) on delete cascade,
  nav_date date not null,
  nav numeric not null check (nav > 0),
  primary key (scheme_id, nav_date)
);

alter table public.nps_schemes enable row level security;
alter table public.nps_navs enable row level security;
drop policy if exists "nps_schemes public read" on public.nps_schemes;
create policy "nps_schemes public read" on public.nps_schemes for select using (true);
drop policy if exists "nps_navs public read" on public.nps_navs;
create policy "nps_navs public read" on public.nps_navs for select using (true);

-- Each scheme's latest NAV with the NAV on or before each look-back date.
-- Simple change up to a year; compound annual over three years.
create or replace view public.nps_scheme_returns with (security_invoker = true) as
with latest as (
  select distinct on (scheme_id) scheme_id, nav_date, nav
  from public.nps_navs
  order by scheme_id, nav_date desc
),
back as (
  select l.scheme_id, l.nav_date, l.nav,
    (select h.nav from public.nps_navs h where h.scheme_id = l.scheme_id and h.nav_date < l.nav_date order by h.nav_date desc limit 1) as nav_prev,
    (select h.nav from public.nps_navs h where h.scheme_id = l.scheme_id and h.nav_date <= l.nav_date - 30 order by h.nav_date desc limit 1) as nav_1m,
    (select h.nav from public.nps_navs h where h.scheme_id = l.scheme_id and h.nav_date <= l.nav_date - 91 order by h.nav_date desc limit 1) as nav_3m,
    (select h.nav from public.nps_navs h where h.scheme_id = l.scheme_id and h.nav_date <= l.nav_date - 182 order by h.nav_date desc limit 1) as nav_6m,
    (select h.nav from public.nps_navs h where h.scheme_id = l.scheme_id and h.nav_date <= l.nav_date - 365 order by h.nav_date desc limit 1) as nav_1y,
    (select h.nav from public.nps_navs h where h.scheme_id = l.scheme_id and h.nav_date <= l.nav_date - 1096 order by h.nav_date desc limit 1) as nav_3y,
    (select min(h.nav_date) from public.nps_navs h where h.scheme_id = l.scheme_id) as history_from
  from latest l
)
select s.scheme_id, s.scheme_name, s.pfm, s.pfm_short, s.scheme_group, s.asset_class, s.plan,
  b.nav_date, b.nav, b.history_from,
  round((b.nav / nullif(b.nav_prev, 0) - 1) * 100, 2) as ret_1d,
  round((b.nav / nullif(b.nav_1m, 0) - 1) * 100, 2) as ret_1m,
  round((b.nav / nullif(b.nav_3m, 0) - 1) * 100, 2) as ret_3m,
  round((b.nav / nullif(b.nav_6m, 0) - 1) * 100, 2) as ret_6m,
  round((b.nav / nullif(b.nav_1y, 0) - 1) * 100, 2) as ret_1y,
  round(((power(b.nav / nullif(b.nav_3y, 0), 1.0 / 3) - 1) * 100)::numeric, 2) as ret_3y
from public.nps_schemes s
join back b using (scheme_id);

grant select on public.nps_schemes, public.nps_navs, public.nps_scheme_returns to anon, authenticated;

-- Check after applying: select scheme_group, count(*) from nps_scheme_returns group by 1;
