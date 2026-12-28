-- company_order_totals also says how far back the announcements go: the history is filled in a few weeks
-- a night, and until a year is in, a count must not be called a year's.
create or replace view company_order_totals with (security_invoker = true) as
  select symbol, max(company) as company, count(*)::int as orders, count(amount)::int as valued, sum(amount) as amount,
    count(*) filter (where abroad)::int as abroad, max(event_date) as latest,
    (select (min(filed_at) at time zone 'Asia/Kolkata')::date from company_events) as since
  from company_events
  where kind = 'order' and not is_update and event_date > current_date - 365
  group by symbol;
revoke all on company_order_totals from anon, authenticated;
grant select on company_order_totals to anon, authenticated;
create index if not exists company_events_filed_at on company_events (filed_at);
