-- A bond NSE still lists some days after it was repaid no longer counts as listed; the bonds page leaves it out too.
-- What traded on the latest day is unchanged. Same columns as 20261229110000_nse_bonds.sql.
create or replace view nse_bond_summary with (security_invoker = true) as
select b.kind, (count(*) filter (where u.unpaid))::int as listed, l.day as traded_on,
  (count(*) filter (where b.traded_on = l.day))::int as traded,
  sum(b.value) filter (where b.traded_on = l.day) as value,
  sum(b.outstanding) filter (where u.unpaid) as outstanding
from nse_bonds b
join (select kind, max(traded_on) as day from nse_bonds group by kind) l using (kind)
cross join lateral (select b.matures_on is null or b.matures_on >= (now() at time zone 'Asia/Kolkata')::date as unpaid) u
group by b.kind, l.day;
