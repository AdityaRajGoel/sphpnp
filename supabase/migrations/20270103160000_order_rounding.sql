-- Dilip Buildcon's order from NBCC was told as 901.43 crore at the award and 901.4305797 crore at the signing, so it
-- counted twice. Two notices up to 1% apart are now one order too, when the party and the long title are the same.
-- Otherwise the view of 20261230100000_order_sizes.sql. The same rules as supabase/functions/_shared/order-rules.ts.
create or replace view counted_orders with (security_invoker = true) as
  -- Not materialized, so that a read for one company uses its index instead of checking every order's wording.
  with orders as not materialized (
    select *, regexp_replace(lower(coalesce(party, '')), '[^a-z0-9]+', '', 'g') as party_key,
      left(regexp_replace(lower(coalesce(title, '')), '[^a-z0-9]+', '', 'g'), 120) as title_key
    from company_events
    where kind = 'order' and not is_update
      and (concat(title, ' ', detail) !~* '(\m(emerged|declared|adjudged|become|became)\M.{0,40}|\mis (the )?)\m(L-?1\M|lowest bidder)'
        or concat(title, ' ', detail) ~* '\m(received|secured|bagged)\M.{0,60}\m(letter of (award|acceptance|intent)|LOA|LOI|work order|contract)\M|\m(has|have) been awarded\M')
  )
  select o.event_key, o.symbol, o.company, o.kind, o.event_date, o.filed_at, o.party, o.party_symbol, o.country, o.abroad,
    o.amount, o.pct, o.title, o.detail, o.timeline, o.is_update, o.extra, o.source_url, o.first_filed_at
  from orders o
  where o.event_date > current_date - 365 and not exists (
    select 1 from orders f
    where f.symbol = o.symbol and f.event_date < o.event_date and f.event_date >= o.event_date - 180
      and ((f.amount = o.amount
          and ((f.party_key <> '' and f.party_key = o.party_key) or (length(f.title_key) >= 40 and f.title_key = o.title_key) or f.amount % 100000 <> 0))
        or (abs(f.amount - o.amount) <= 0.01 * o.amount
          and f.party_key <> '' and f.party_key = o.party_key and length(f.title_key) >= 40 and f.title_key = o.title_key))
  );
revoke all on counted_orders from anon, authenticated;
grant select on counted_orders to anon, authenticated;
