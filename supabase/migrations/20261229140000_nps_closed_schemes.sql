-- NPS asset class A was discontinued on 16 January 2026. NPS Trust set its NAV to a flat 10
-- the next day and still publishes it, so the view showed losses of up to 58% in a year for
-- schemes that had simply closed. Their record now ends on the last real NAV.
-- Same columns as 20261213120000_nps_returns_5y.sql.
create or replace view public.nps_scheme_returns with (security_invoker = true) as
with back as (
  select s.scheme_id, l.nav_date, l.nav,
    (select h.nav from public.nps_navs h where h.scheme_id = s.scheme_id and h.nav_date < l.nav_date order by h.nav_date desc limit 1) as nav_prev,
    (select h.nav from public.nps_navs h where h.scheme_id = s.scheme_id and h.nav_date <= l.nav_date - 30 order by h.nav_date desc limit 1) as nav_1m,
    (select h.nav from public.nps_navs h where h.scheme_id = s.scheme_id and h.nav_date <= l.nav_date - 91 order by h.nav_date desc limit 1) as nav_3m,
    (select h.nav from public.nps_navs h where h.scheme_id = s.scheme_id and h.nav_date <= l.nav_date - 182 order by h.nav_date desc limit 1) as nav_6m,
    (select h.nav from public.nps_navs h where h.scheme_id = s.scheme_id and h.nav_date <= l.nav_date - 365 order by h.nav_date desc limit 1) as nav_1y,
    (select h.nav from public.nps_navs h where h.scheme_id = s.scheme_id and h.nav_date <= l.nav_date - 1096 order by h.nav_date desc limit 1) as nav_3y,
    (select min(h.nav_date) from public.nps_navs h where h.scheme_id = s.scheme_id) as history_from,
    (select h.nav from public.nps_navs h where h.scheme_id = s.scheme_id and h.nav_date <= l.nav_date - 1826 order by h.nav_date desc limit 1) as nav_5y
  from public.nps_schemes s
  cross join lateral (
    select n.nav_date, n.nav from public.nps_navs n
    where n.scheme_id = s.scheme_id and (s.asset_class is distinct from 'A' or n.nav_date <= date '2026-01-16')
    order by n.nav_date desc limit 1
  ) l
)
select s.scheme_id, s.scheme_name, s.pfm, s.pfm_short, s.scheme_group, s.asset_class, s.plan,
  b.nav_date, b.nav, b.history_from,
  round((b.nav / nullif(b.nav_prev, 0) - 1) * 100, 2) as ret_1d,
  round((b.nav / nullif(b.nav_1m, 0) - 1) * 100, 2) as ret_1m,
  round((b.nav / nullif(b.nav_3m, 0) - 1) * 100, 2) as ret_3m,
  round((b.nav / nullif(b.nav_6m, 0) - 1) * 100, 2) as ret_6m,
  round((b.nav / nullif(b.nav_1y, 0) - 1) * 100, 2) as ret_1y,
  round((power(b.nav / nullif(b.nav_3y, 0), 1.0 / 3) - 1) * 100, 2) as ret_3y,
  round((power(b.nav / nullif(b.nav_5y, 0), 1.0 / 5) - 1) * 100, 2) as ret_5y
from public.nps_schemes s
join back b using (scheme_id);

grant select on public.nps_scheme_returns to anon, authenticated;
