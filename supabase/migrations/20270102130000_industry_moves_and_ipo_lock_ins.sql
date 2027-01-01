-- Lines of business compared over a day to a year. The middle company stands for each: an average would follow one
-- small share that doubled. Five companies at least, so that a middle means something. Names are BSE's own.
create or replace view industry_moves with (security_invoker = true) as
select l.sub_industry as industry,
  count(*)::int as companies,
  count(*) filter (where l.change_pct > 0)::int as rising,
  max(l.trade_date) as trade_date,
  sum(l.market_cap_cr) as market_cap_cr,
  round((percentile_cont(0.5) within group (order by l.pe))::numeric, 2) as pe,
  round((percentile_cont(0.5) within group (order by l.change_pct))::numeric, 2) as change_1d,
  round((percentile_cont(0.5) within group (order by p.change_1w))::numeric, 2) as change_1w,
  round((percentile_cont(0.5) within group (order by p.change_1m))::numeric, 2) as change_1m,
  round((percentile_cont(0.5) within group (order by p.change_3m))::numeric, 2) as change_3m,
  round((percentile_cont(0.5) within group (order by p.change_6m))::numeric, 2) as change_6m,
  round((percentile_cont(0.5) within group (order by p.change_1y))::numeric, 2) as change_1y
from listed_company_figures l
left join stock_period_returns p on p.symbol = l.symbol
where l.sub_industry is not null
group by l.sub_industry
having count(*) >= 5;
revoke all on industry_moves from anon, authenticated;
grant select on industry_moves to anon, authenticated;

-- The days from which an IPO's anchor investors may sell: half their shares 30 days after allotment, the rest after 90.
-- Both stand as text ("Fri, Jan 29, 2027") inside the issue's own page, whose whole JSON is too large to send for a list.
create or replace view ipo_lock_ins with (security_invoker = true) as
select slug, name, board, issue_size_crore, data_as_of,
  to_date(half, 'Mon DD, YYYY') as half_free_on,
  to_date(rest, 'Mon DD, YYYY') as rest_free_on
from (
  select slug, name, board, issue_size_crore, data_as_of,
    substring(details::text from 'lock-in period end date for 50% shares[^"]*", "[A-Z][a-z]{2}, ((?:Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec) [0-9]{1,2}, 20[0-9]{2})"') as half,
    substring(details::text from 'lock-in period end date for remaining shares[^"]*", "[A-Z][a-z]{2}, ((?:Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec) [0-9]{1,2}, 20[0-9]{2})"') as rest
  from ipos
  where listing_date > current_date - 120
) dated
where half is not null or rest is not null;
revoke all on ipo_lock_ins from anon, authenticated;
grant select on ipo_lock_ins to anon, authenticated;
