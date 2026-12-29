-- What foreign (FII) and domestic (DII) institutions hold in each company at the latest quarter end,
-- against the quarter before. Read by /screens.
-- Only quarter ends are compared: a filing made in between (after a share issue, say) is passed over,
-- not taken as the latest quarter. Left out: companies that file half-yearly, and companies whose last
-- quarter end is more than about four months old.
create or replace view institution_holding_changes with (security_invoker = true) as
  select p.symbol, coalesce(n.name, p.company_name) as company_name, h.holder ->> 'category' as category, l.quarter_end, l.pct, l.before_pct, round(l.pct - l.before_pct, 2) as change
  from stock_profiles p
  left join nse_securities n on n.symbol = p.symbol
  cross join lateral jsonb_array_elements(case when jsonb_typeof(p.shareholding) = 'array' then p.shareholding else '[]'::jsonb end) h(holder)
  cross join lateral (
    select q.day as quarter_end, q.pct, lead(q.pct) over w as before_pct, lead(q.day) over w as before_day
    from (select (x ->> 'date')::date as day, (x ->> 'pct')::numeric as pct from jsonb_array_elements(h.holder -> 'points') x) q
    where q.day = (date_trunc('quarter', q.day::timestamp) + interval '3 months - 1 day')::date
    window w as (order by q.day desc)
    order by q.day desc limit 1
  ) l
  where h.holder ->> 'category' in ('FII', 'DII')
    and l.before_day = (date_trunc('quarter', l.quarter_end::timestamp) - interval '1 day')::date
    and l.quarter_end > current_date - 140
    and l.pct is not null and l.before_pct is not null;
revoke all on institution_holding_changes from anon, authenticated;
grant select on institution_holding_changes to anon, authenticated;
