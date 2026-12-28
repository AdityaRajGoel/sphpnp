-- NSE's ETF board carries the NAV of the trading day before, with yesterday's date on it. AMFI publishes the day's own
-- NAV in the evening, so from then on the price is set beside that one: a Monday's price was being measured
-- against Thursday's NAV. The board's figure stays until AMFI's arrives. A gap of over a fifth between
-- the two is a unit split or another plan, not a day's move, and is left alone. Same columns as before.
create or replace view etf_overview with (security_invoker = true) as
select e.symbol, m.scheme_name as name, m.amc, l.isin, l.kind, l.tracks, coalesce(l.underlying, e.underlying) as underlying, l.listed_on, l.face_value,
  e.price, e.change_pct,
  case when own.day then m.nav else e.nav end as nav,
  case when own.day then m.nav_date else e.nav_date end as nav_date,
  case when own.day then round((e.price / m.nav - 1) * 100, 2) else e.premium_pct end as premium_pct,
  e.volume, e.value, e.week52_high, e.week52_low, e.as_of,
  m.scheme_code, m.nav as fund_nav, m.nav_date as fund_nav_date, m.ret_1m, m.ret_3m, m.ret_6m, m.ret_1y, m.ret_3y, m.ret_5y
from nse_etfs e
left join nse_etf_list l on l.symbol = e.symbol
left join mf_schemes m on m.nse_symbol = e.symbol
cross join lateral (
  select coalesce(m.nav > 0 and m.nav_date = (e.as_of at time zone 'Asia/Kolkata')::date and m.nav / nullif(coalesce(e.nav, e.price), 0) between 0.8 and 1.25, false) as day
) own;
grant select on etf_overview to anon, authenticated;
