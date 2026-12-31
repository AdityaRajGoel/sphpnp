-- Orders against the company's yearly sales, each order counted once.

-- The latest full year's sales, in rupees. Statements are in crore. Left out: companies whose last year
-- is more than about 18 months old, and sales under one crore, where a percentage says nothing.
create or replace view company_yearly_sales with (security_invoker = true) as
  select s.symbol, y.year_end, y.sales * 10000000 as sales
  from stock_statements s
  cross join lateral (
    select r -> 'values' as vals from jsonb_array_elements(s.rows) r where lower(r ->> 'label') in ('sales', 'revenue') limit 1
  ) l
  cross join lateral (
    select p.day as year_end, (l.vals ->> (p.n::int - 1))::numeric as sales
    from unnest(s.period_ends) with ordinality p(day, n)
    where p.day is not null and jsonb_typeof(l.vals -> (p.n::int - 1)) = 'number'
    order by p.day desc limit 1
  ) y
  where s.statement = 'yoy_results' and y.sales >= 1 and y.year_end > current_date - 550;
revoke all on company_yearly_sales from anon, authenticated;
grant select on company_yearly_sales to anon, authenticated;

-- When a filing was first made. A corrected filing overwrites filed_at with its own time, which moved an
-- order to another day of the daily record.
alter table company_events add column if not exists first_filed_at timestamptz;
update company_events set first_filed_at = filed_at where first_filed_at is null;

-- Customer names stored with the sentence after them, or a sentence in place of a name. The parser
-- (company-event-text.ts, partyName) now drops both; filings already read are not read again.
update company_events set party = regexp_replace(party, '^(.{3,90}?\y(?:Limited|Ltd|LLP|Inc|Corporation|GmbH)\y\.?(?:\s*\([^)]*\))?)\.?\s+(?:Order|LOA|Having|The|This|Contract|Work|It|For)\y.*$', '\1')
where party ~ '^.{3,90}?\y(?:Limited|Ltd|LLP|Inc|Corporation|GmbH)\y\.?(?:\s*\([^)]*\))?\.?\s+(?:Order|LOA|Having|The|This|Contract|Work|It|For)\y';
update company_events set party = null where party ~* '\yhave been received\y|\yyet to be incorporated\y|\yprotected from disclosure\y';

create or replace function store_company_event(p_event jsonb) returns void
language sql security definer set search_path = public as $$
  insert into company_events as e (event_key, symbol, company, kind, event_date, filed_at, first_filed_at, party, party_symbol, country, abroad,
    amount, pct, title, detail, timeline, is_update, extra, source_url)
  select r.event_key, r.symbol, r.company, r.kind, r.event_date, r.filed_at, r.filed_at, r.party, r.party_symbol, r.country, r.abroad,
    r.amount, r.pct, r.title, r.detail, r.timeline, r.is_update, coalesce(r.extra, '{}'::jsonb), r.source_url
  from jsonb_populate_record(null::company_events, p_event) r
  on conflict (event_key) do update set company = excluded.company, filed_at = excluded.filed_at, party = excluded.party,
    party_symbol = excluded.party_symbol, country = excluded.country, abroad = excluded.abroad, amount = excluded.amount, pct = excluded.pct,
    title = excluded.title, detail = excluded.detail, timeline = excluded.timeline, extra = excluded.extra,
    source_url = excluded.source_url, updated_at = now()
  where excluded.filed_at >= e.filed_at;
  -- History is read backwards, so the first filing can arrive after its correction.
  update company_events set first_filed_at = (p_event ->> 'filed_at')::timestamptz
  where event_key = p_event ->> 'event_key' and first_filed_at > (p_event ->> 'filed_at')::timestamptz;
$$;
revoke all on function store_company_event(jsonb) from public, anon, authenticated;
grant execute on function store_company_event(jsonb) to service_role;

-- Orders of the last twelve months, each at its first announcement. A contract is often announced at the
-- award and again at the signing, which counted it twice; and a lowest bid is not an order yet.
-- The same rules as supabase/functions/_shared/order-rules.ts; change both together.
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
    where f.symbol = o.symbol and f.amount = o.amount and f.event_date < o.event_date and f.event_date >= o.event_date - 180
      and ((f.party_key <> '' and f.party_key = o.party_key) or (length(f.title_key) >= 40 and f.title_key = o.title_key) or f.amount % 100000 <> 0)
  );
revoke all on counted_orders from anon, authenticated;
grant select on counted_orders to anon, authenticated;

-- Orders that gave a value, with that value as a share of a year's sales.
create or replace view company_order_sizes with (security_invoker = true) as
  select o.*, s.sales, s.year_end, round(o.amount * 100 / s.sales, 2) as sales_pct
  from counted_orders o join company_yearly_sales s on s.symbol = o.symbol
  where o.amount is not null;
revoke all on company_order_sizes from anon, authenticated;
grant select on company_order_sizes to anon, authenticated;

-- The totals now count each order once. Same columns as before.
create or replace view company_order_totals with (security_invoker = true) as
  select symbol, max(company) as company, count(*)::int as orders, count(amount)::int as valued, sum(amount) as amount,
    count(*) filter (where abroad)::int as abroad, max(event_date) as latest,
    (select (min(filed_at) at time zone 'Asia/Kolkata')::date from company_events) as since
  from counted_orders
  group by symbol;
revoke all on company_order_totals from anon, authenticated;
grant select on company_order_totals to anon, authenticated;
