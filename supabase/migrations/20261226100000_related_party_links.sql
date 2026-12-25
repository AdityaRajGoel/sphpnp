-- Which companies on this site do business with each other, for "Business with other listed
-- companies" on the stock pages and "Dealings with listed companies" on /unlisted-space/:slug.
-- Rebuilt nightly by sync-stock-filings {"dataset":"links"} from the related-party deals
-- companies file with the exchange. Companies only, never people.
create table if not exists related_party_links (
  filer         text not null,
  filer_name    text not null,
  target_kind   text not null check (target_kind in ('stock', 'unlisted')),
  -- NSE symbol, or the slug of an unlisted company's page.
  target        text not null,
  target_name   text not null,
  relationship  text,
  -- [{"type": "...", "amount": rupees over the half year}], largest first.
  deals         jsonb not null,
  -- True when a subsidiary of the filer made the deals, not the filer itself.
  by_subsidiary boolean not null default false,
  period_end    date not null,
  source_url    text,
  updated_at    timestamptz not null default now(),
  primary key (filer, target_kind, target)
);
create index if not exists related_party_links_target_idx on related_party_links (target_kind, target);

alter table related_party_links enable row level security;
drop policy if exists "Public can view related party links" on related_party_links;
create policy "Public can view related party links" on related_party_links for select using (true);
revoke all on related_party_links from anon, authenticated;
grant select on related_party_links to anon, authenticated;

-- The day's estimated price of each unlisted company, one row a day, written by
-- sync-unlisted-quotes, so a company without a collected history builds up its own chart.
create table if not exists unlisted_price_history (
  -- companyKey(company name): the slug of the company's page.
  match_key  text not null,
  price_date date not null,
  price      numeric not null check (price > 0),
  primary key (match_key, price_date)
);

alter table unlisted_price_history enable row level security;
drop policy if exists "Public can view unlisted price history" on unlisted_price_history;
create policy "Public can view unlisted price history" on unlisted_price_history for select using (true);
revoke all on unlisted_price_history from anon, authenticated;
grant select on unlisted_price_history to anon, authenticated;

-- When each quarter's results reached the exchange, for "Price around results". stock_filings
-- itself is private (it is the reading queue), so this view deliberately runs with its owner's
-- rights and shows only these three columns.
create or replace view stock_result_dates as
  select symbol, period_end, min(filed_at) as filed_at
  from stock_filings
  where kind = 'financials' and filed_at is not null
  group by symbol, period_end;
revoke all on stock_result_dates from anon, authenticated;
grant select on stock_result_dates to anon, authenticated;

-- One line per listed company with BSE's name for its line of business: the closest companies
-- on a stock page, and the listed companies in an unlisted company's business.
create or replace view listed_company_figures with (security_invoker = true) as
  select m.symbol, s.name, p.sub_industry, m.close, m.change_pct, m.market_cap_cr, m.pe, m.high_52, m.low_52, m.trade_date
  from stock_lite_metrics m
  join nse_securities s on s.symbol = m.symbol
  left join company_profiles p on p.symbol = m.symbol;
revoke all on listed_company_figures from anon, authenticated;
grant select on listed_company_figures to anon, authenticated;
