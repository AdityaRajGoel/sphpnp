-- New shares sold to large investors: NSE's QIP and preferential-issue lists (ShareIssue in
-- _shared/nse-share-issues.ts). Written by sync-nse-extras.
create table if not exists nse_share_issues (
  kind         text not null check (kind in ('qip', 'preferential')),
  app_id       text not null,
  symbol       text not null,
  company      text,
  allotted_on  date not null,
  listed_on    date,
  submitted_on date,
  shares       numeric,
  price        numeric,
  -- Null when the filed amount is over 2% from shares times price.
  amount       numeric,
  -- Only the QIP list says how many bought.
  buyers       integer,
  revised      boolean not null default false,
  filing_url   text,
  fetched_at   timestamptz not null default now(),
  primary key (kind, app_id)
);
create index if not exists nse_share_issues_symbol on nse_share_issues (symbol, allotted_on desc);

alter table nse_share_issues enable row level security;
drop policy if exists "Public can view NSE share issues" on nse_share_issues;
create policy "Public can view NSE share issues" on nse_share_issues for select using (true);
revoke all on nse_share_issues from anon, authenticated;
grant select on nse_share_issues to anon, authenticated;
