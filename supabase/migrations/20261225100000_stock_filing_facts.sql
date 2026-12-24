-- Deeper facts from companies' own exchange filings: business segments, the board and
-- investor complaints, related-party deals, sustainability figures and shareholder votes.
-- Collected by sync-stock-filings.

-- Every filing NSE lists, and whether it has been read. NSE lists the whole market at once,
-- so a night's work is only what is new; the queue is private.
create table if not exists stock_filings (
  xbrl_url    text primary key check (xbrl_url like 'https://nsearchives.nseindia.%'),
  symbol      text not null,
  kind        text not null check (kind in ('financials', 'governance', 'sustainability')),
  -- Financials come as two separate filings; the others have no basis.
  basis       text check (basis in ('consolidated', 'standalone')),
  period_end  date not null,
  filed_at    timestamptz not null,
  read_at     timestamptz,
  -- NSE lists some filings before (or without ever) serving the document.
  attempts    int not null default 0,
  last_try_at timestamptz,
  listed_at   timestamptz not null default now()
);
create index if not exists stock_filings_symbol_idx on stock_filings (symbol, kind, period_end desc);

alter table stock_filings enable row level security;
revoke all on stock_filings from anon, authenticated;

create table if not exists stock_filing_facts (
  symbol     text not null,
  kind       text not null check (kind in ('segments', 'governance', 'related_parties', 'sustainability', 'votes')),
  -- Quarter end, year end, or the meeting's date for votes.
  period_end date not null,
  basis      text check (basis in ('consolidated', 'standalone')),
  -- Shapes: _shared/filing-*.ts. Never a PAN or a birth date.
  data       jsonb not null,
  source_url text,
  filed_at   timestamptz,
  fetched_at timestamptz not null default now(),
  primary key (symbol, kind, period_end)
);

alter table stock_filing_facts enable row level security;
drop policy if exists "Public can view stock filing facts" on stock_filing_facts;
create policy "Public can view stock filing facts" on stock_filing_facts for select using (true);
revoke all on stock_filing_facts from anon, authenticated;
grant select on stock_filing_facts to anon, authenticated;

-- Seats on listed boards, one row per director and company, from each company's latest
-- governance filing: answers "which other listed boards is this person on?".
create or replace view listed_board_seats with (security_invoker = true) as
  select f.symbol, d.value ->> 'din' as din, d.value ->> 'name' as name, d.value ->> 'category' as category, f.period_end
  from (select distinct on (symbol) symbol, period_end, data from stock_filing_facts where kind = 'governance' order by symbol, period_end desc) f
  cross join lateral jsonb_array_elements(f.data -> 'directors') d
  where d.value ->> 'din' is not null;
revoke all on listed_board_seats from anon, authenticated;
grant select on listed_board_seats to anon, authenticated;

-- What to read next, newest period first. Only filings a page will use:
--   the latest governance and sustainability filing of each company;
--   five quarters of results for segments, consolidated where the company files it, going
--   past the latest quarter only for companies whose latest one had segments;
--   the latest March or September standalone results, which carry the related-party deals.
-- A revision replaces the filing it revises. A document that fails is tried again the next
-- day; after three tries the version before it, or the period before, is read instead.
create or replace function next_stock_filings(p_limit int)
returns table (xbrl_url text, symbol text, kind text, basis text, period_end date, filed_at timestamptz, take_segments boolean)
language sql stable security definer set search_path = public as $$
  with latest as (
    select distinct on (s.symbol, s.kind, s.period_end, s.basis) s.*
    from stock_filings s
    where s.period_end >= current_date - interval '19 months' and (s.read_at is not null or s.attempts < 3)
    order by s.symbol, s.kind, s.period_end, s.basis, s.filed_at desc
  ), ranked as (
    select l.*,
      l.kind = 'financials' and (l.basis = 'consolidated' or not exists (
        select 1 from latest c where c.symbol = l.symbol and c.kind = 'financials' and c.period_end = l.period_end and c.basis = 'consolidated')) as main_results,
      dense_rank() over (partition by l.symbol, l.kind order by l.period_end desc) as age,
      l.kind = 'financials' and l.basis = 'standalone' and extract(month from l.period_end) in (3, 9)
        and l.period_end = max(l.period_end) filter (where l.basis = 'standalone' and extract(month from l.period_end) in (3, 9)) over (partition by l.symbol, l.kind) as has_deals
    from latest l
  )
  select r.xbrl_url, r.symbol, r.kind, r.basis, r.period_end, r.filed_at, r.main_results
  from ranked r
  where r.read_at is null and (r.last_try_at is null or r.last_try_at < now() - interval '20 hours')
    and case when r.kind = 'financials'
      then r.has_deals or (r.main_results and (r.age = 1 or (r.age <= 5 and exists (
        select 1 from stock_filing_facts f where f.symbol = r.symbol and f.kind = 'segments' and f.period_end > r.period_end))))
      else r.age = 1 end
  order by r.age, r.period_end desc, r.symbol, r.kind
  limit least(greatest(p_limit, 1), 500)
$$;
revoke all on function next_stock_filings(int) from public, anon, authenticated;
grant execute on function next_stock_filings(int) to service_role;
