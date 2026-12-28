-- What listed companies tell NSE as it happens, from their structured announcements: orders won and
-- who gave them, companies bought, sold and formed, joint ventures, new capacity, plants started,
-- launches, licences and closures. Read by sync-stock-filings (_shared/company-events.ts).

-- Every announcement listed, and whether it has been read. Private.
create table if not exists company_event_filings (
  xbrl_url    text primary key check (xbrl_url like 'https://nsearchives.nseindia.%'),
  symbol      text not null,
  company     text,
  filed_at    timestamptz not null,
  revision    boolean not null default false,
  read_at     timestamptz,
  attempts    int not null default 0,
  last_try_at timestamptz,
  listed_at   timestamptz not null default now()
);
create index if not exists company_event_filings_unread_idx on company_event_filings (filed_at desc) where read_at is null;
alter table company_event_filings enable row level security;
revoke all on company_event_filings from anon, authenticated;

create table if not exists company_events (
  -- Symbol, kind, date, the other party and what was ordered: a corrected filing has the key of the one it corrects.
  event_key    text primary key,
  symbol       text not null,
  company      text,
  kind         text not null check (kind in ('order', 'order_given', 'order_changed', 'acquisition', 'new_company', 'sale', 'merger',
                 'restructuring', 'agreement', 'capacity', 'started', 'new_business', 'launch', 'licence', 'closure', 'disruption')),
  event_date   date not null,
  filed_at     timestamptz not null,
  -- Customer, company bought, partner, plant, product or authority, by kind. Never a private person.
  party        text,
  party_symbol text,
  country      text,
  abroad       boolean,
  -- Rupees; null when the filing gives none, or gives one its own text contradicts.
  amount       numeric check (amount > 0),
  pct          numeric,
  title        text,
  detail       text,
  timeline     text,
  is_update    boolean not null default false,
  extra        jsonb not null default '{}'::jsonb,
  source_url   text not null,
  updated_at   timestamptz not null default now()
);
create index if not exists company_events_symbol_idx on company_events (symbol, event_date desc);
create index if not exists company_events_party_idx on company_events (party_symbol, event_date desc) where party_symbol is not null;
create index if not exists company_events_date_idx on company_events (event_date desc, filed_at desc);
alter table company_events enable row level security;
drop policy if exists "Public can view company events" on company_events;
create policy "Public can view company events" on company_events for select using (true);
revoke all on company_events from anon, authenticated;
grant select on company_events to anon, authenticated;

-- Filings are read newest first, so an older version must not overwrite the correction already stored.
create or replace function store_company_event(p_event jsonb) returns void
language sql security definer set search_path = public as $$
  insert into company_events as e (event_key, symbol, company, kind, event_date, filed_at, party, party_symbol, country, abroad,
    amount, pct, title, detail, timeline, is_update, extra, source_url)
  select r.event_key, r.symbol, r.company, r.kind, r.event_date, r.filed_at, r.party, r.party_symbol, r.country, r.abroad,
    r.amount, r.pct, r.title, r.detail, r.timeline, r.is_update, coalesce(r.extra, '{}'::jsonb), r.source_url
  from jsonb_populate_record(null::company_events, p_event) r
  on conflict (event_key) do update set company = excluded.company, filed_at = excluded.filed_at, party = excluded.party,
    party_symbol = excluded.party_symbol, country = excluded.country, abroad = excluded.abroad, amount = excluded.amount, pct = excluded.pct,
    title = excluded.title, detail = excluded.detail, timeline = excluded.timeline, extra = excluded.extra,
    source_url = excluded.source_url, updated_at = now()
  where excluded.filed_at >= e.filed_at;
$$;
revoke all on function store_company_event(jsonb) from public, anon, authenticated;
grant execute on function store_company_event(jsonb) to service_role;

-- Orders of the last twelve months, company by company: how many, their total where a value was given,
-- and how many came from abroad.
create or replace view company_order_totals with (security_invoker = true) as
  select symbol, max(company) as company, count(*)::int as orders, count(amount)::int as valued, sum(amount) as amount,
    count(*) filter (where abroad)::int as abroad, max(event_date) as latest
  from company_events
  where kind = 'order' and not is_update and event_date > current_date - 365
  group by symbol;
revoke all on company_order_totals from anon, authenticated;
grant select on company_order_totals to anon, authenticated;

-- Stored sustainability reports were read before the parser took the business itself from them (what the
-- company does, who buys from it, the companies it holds): read those filings once more.
update stock_filings f set read_at = null, attempts = 0, last_try_at = null
where f.kind = 'sustainability' and f.read_at is not null and exists (
  select 1 from stock_filing_facts s where s.symbol = f.symbol and s.kind = 'sustainability' and s.period_end = f.period_end and not s.data ? 'business');
