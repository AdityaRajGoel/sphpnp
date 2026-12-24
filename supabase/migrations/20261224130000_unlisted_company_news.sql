-- News, orders, deals and filings for every unlisted company page (/unlisted-space/:slug),
-- collected by sync-unlisted-news. Before this, only the 28 companies with a page at one
-- price service had a news search at all, and each night's result replaced the last.
--
-- One row per story, kept for three years, so a company page builds up a history.
create table if not exists unlisted_company_news (
  -- companyKey(company name): the slug of the company's page.
  match_key    text not null,
  -- The headline as lowercase words: the same story fetched twice stays one row.
  title_key    text not null,
  title        text not null,
  source       text not null,
  url          text not null check (url like 'https://%'),
  published_at timestamptz not null,
  -- What the headline is about, never whether it is good or bad (_shared/unlisted-news.ts).
  topic        text not null check (topic in ('order', 'deal', 'ipo', 'results', 'rating', 'people', 'business', 'legal', 'other')),
  -- "filing": a listed company's own exchange filing that names this company.
  kind         text not null default 'news' check (kind in ('news', 'filing')),
  updated_at   timestamptz not null default now(),
  primary key (match_key, title_key)
);

create index if not exists unlisted_company_news_latest_idx
  on unlisted_company_news (match_key, published_at desc);

alter table unlisted_company_news enable row level security;

drop policy if exists "Public can view unlisted company news" on unlisted_company_news;
create policy "Public can view unlisted company news"
  on unlisted_company_news for select
  using (true);

revoke all on unlisted_company_news from anon, authenticated;
grant select on unlisted_company_news to anon, authenticated;
