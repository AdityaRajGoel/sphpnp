-- Insider trades as filed carry three faults that every total then repeats:
--   the same trade filed again (PTC Industries' sales of December 2026 read 212 crore, not 106),
--   the price of one share typed as the whole value (Emcure: 14,00,000 shares for 2,244 rupees),
--   a value that does not fit the day's price at all.
-- repair_insider_trades marks the first and third and corrects the second; sync-nse-disclosures calls it after each
-- run. The value as the company typed it stays in its filing (xbrl_url).
alter table public.nse_insider_trades
  add column if not exists repeated boolean not null default false,
  add column if not exists value_fits boolean;
comment on column public.nse_insider_trades.repeated is 'The same trade is in an earlier filing too. Left out of lists and totals.';
comment on column public.nse_insider_trades.value_fits is 'Market trades in shares: value per share within 40% of that day''s NSE close. Null when it cannot be checked.';

-- p_symbols null means every company; p_days counts back from today over the day of disclosure, null means all.
create or replace function public.repair_insider_trades(p_symbols text[] default null, p_days integer default null)
returns table (changed integer, corrected integer)
language sql
volatile
security invoker
set search_path = public
as $$
  with lines as (
    select i.disclosure_id, i.symbol, i.quantity, i.value, i.repeated, i.value_fits, i.disclosed_at,
      i.mode ~* '^market' and i.security ~* '^equity' and i.transaction in ('buy', 'sell') and i.quantity > 0 and i.value > 0 as market,
      coalesce(i.traded_to, (i.disclosed_at at time zone 'Asia/Kolkata')::date) as day,
      -- As the /insider-trades page does it: equal lines inside one filing may be different people, so they stay.
      dense_rank() over (partition by i.symbol, i.category, i.transaction, i.mode, i.security, i.quantity, i.value, i.traded_from, i.traded_to, i.holding_after_pct
        order by i.disclosed_at nulls last, i.xbrl_url) > 1 as again
    from nse_insider_trades i
    where p_symbols is null or i.symbol = any (p_symbols)
  ), priced as (
    select l.*, e.close
    from lines l
    left join lateral (
      select e.close from eq_eod e
      where l.market and e.symbol = l.symbol and e.exchange = 'NSE' and e.trade_date <= l.day and e.trade_date > l.day - 10
      order by e.trade_date desc limit 1
    ) e on true
    where p_days is null or l.disclosed_at >= now() - make_interval(days => p_days)
  ), judged as (
    select p.*,
      -- Ten shares or more for the price of one.
      coalesce(p.quantity >= 10 and p.value / nullif(p.close, 0) between 0.6 and 1.4, false) as price_typed
    from priced p
  ), wanted as (
    select j.disclosure_id, j.again, j.price_typed,
      case when j.price_typed then j.value * j.quantity else j.value end as value,
      case when j.price_typed then true when j.close > 0 then j.value / j.quantity / j.close between 0.6 and 1.4 end as fits
    from judged j
  ), done as (
    update nse_insider_trades i set repeated = w.again, value = w.value, value_fits = w.fits
    from wanted w
    where w.disclosure_id = i.disclosure_id
      and (i.repeated is distinct from w.again or i.value is distinct from w.value or i.value_fits is distinct from w.fits)
    returning w.price_typed
  )
  select count(*)::int, (count(*) filter (where price_typed))::int from done;
$$;

revoke all on function public.repair_insider_trades(text[], integer) from public, anon, authenticated;
grant execute on function public.repair_insider_trades(text[], integer) to service_role;

select * from public.repair_insider_trades();
-- Once more: a corrected value can turn out to be a trade another filing already gave in full.
select * from public.repair_insider_trades();
