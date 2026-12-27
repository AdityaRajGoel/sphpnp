-- The two exchange bars an IPO's listing performance needs: its first at or after the listing
-- date, and its newest with a close. fetch-ipos read every bar since the earliest listing for
-- this, some 37,000 rows in 37 requests a visit, and now and then ran into the time limit.
-- One jsonb value, so the 1,000-row cap on answers does not apply.
create or replace function public.ipo_listing_bars(p_slugs text[])
returns jsonb
language sql
stable
security invoker
set search_path = public
as $$
  select coalesce(jsonb_agg(jsonb_build_object('symbol', n.symbol, 'trade_date', b.trade_date, 'open', b.open, 'close', b.close)), '[]'::jsonb)
  from nse_ipos n
  cross join lateral (
    (select e.trade_date, e.open, e.close from eq_eod e
      where e.symbol = n.symbol and e.exchange = 'NSE' and e.trade_date >= n.listing_date
      order by e.trade_date, e.series limit 1)
    union
    (select e.trade_date, e.open, e.close from eq_eod e
      where e.symbol = n.symbol and e.exchange = 'NSE' and e.trade_date >= n.listing_date and e.close > 0
      order by e.trade_date desc, e.series desc limit 1)
  ) b
  where n.ipo_slug = any (p_slugs) and n.listing_date is not null;
$$;

revoke all on function public.ipo_listing_bars(text[]) from public;
grant execute on function public.ipo_listing_bars(text[]) to anon, authenticated, service_role;
