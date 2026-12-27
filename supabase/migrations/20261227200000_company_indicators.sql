-- Monthly and quarterly figures a regulator or industry body publishes about a listed company
-- before its results: insurers' premium, banks' cards, fund houses' assets. One row for each
-- company and figure; symbol '*' is the whole industry. Written by sync-monthly-data.
create table if not exists company_indicators (
  symbol     text not null,
  -- Metric in _shared/company-indicators.ts.
  metric     text not null,
  -- [[first day of the month, figure, the same figure a year earlier or null], …], oldest first.
  points     jsonb not null,
  latest     date not null,
  fetched_at timestamptz not null default now(),
  primary key (symbol, metric)
);

alter table company_indicators enable row level security;
drop policy if exists "Public can view company indicators" on company_indicators;
create policy "Public can view company indicators" on company_indicators for select using (true);
revoke all on company_indicators from anon, authenticated;
grant select on company_indicators to anon, authenticated;

-- Companies' own monthly and quarterly business updates among their exchange filings. The view
-- and the index share one condition word for word, so a page reads the index and not the
-- 2 lakh filings behind it.
create index if not exists bse_announcements_business_updates_idx on bse_announcements (published_at desc)
  where symbol is not null and (subcategory = 'Monthly Business Updates'
    or subject ~* '\m(business|operational|quarterly) (performance )?updates?\M|\mprovisional (business |key )?(figures|numbers|data|business)\M|\m(sales|production) (volumes?|figures|release|performance)\M')
    and subject !~* '\m(memorandum|mou|agreement|acquisition|incorporat\w*|foundation|insolvency|clarification)\M';

create or replace view company_updates with (security_invoker = true) as
  select news_id, symbol, subject, attachment_url, published_at
  from bse_announcements
  where symbol is not null and (subcategory = 'Monthly Business Updates'
    or subject ~* '\m(business|operational|quarterly) (performance )?updates?\M|\mprovisional (business |key )?(figures|numbers|data|business)\M|\m(sales|production) (volumes?|figures|release|performance)\M')
    and subject !~* '\m(memorandum|mou|agreement|acquisition|incorporat\w*|foundation|insolvency|clarification)\M';
revoke all on company_updates from anon, authenticated;
grant select on company_updates to anon, authenticated;
