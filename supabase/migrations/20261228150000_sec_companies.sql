-- What the US regulator (SEC) holds on the US companies under /global-markets: yearly accounts
-- back to 2008 and the list of filings. Written by sync-sec; public documents.
create table if not exists sec_companies (
  symbol     text primary key,
  cik        integer not null,
  -- RecordYear[] in _shared/sec-accounts.ts, oldest first, whole US dollars.
  years      jsonb,
  years_at   timestamptz,
  -- SecFiling[] in _shared/sec-filings.ts, newest first.
  filings    jsonb,
  filings_at timestamptz
);

alter table sec_companies enable row level security;
drop policy if exists "Public can view SEC companies" on sec_companies;
create policy "Public can view SEC companies" on sec_companies for select using (true);
revoke all on sec_companies from anon, authenticated;
grant select on sec_companies to anon, authenticated;
