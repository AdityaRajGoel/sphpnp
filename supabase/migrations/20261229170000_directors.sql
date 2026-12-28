-- One row per person on the board of an NSE-listed company, rebuilt by sync-stock-filings
-- {"dataset":"directors"} from the companies' latest governance filings (_shared/directors.ts).
-- din is the public director number that tells apart people who share a name. It is a key only:
-- no page or address shows it. No birth date, tax number or address is read from the filings.
create table if not exists directors (
  din        text primary key,
  slug       text not null unique,
  name       text not null,
  name_key   text not null,
  boards     int not null check (boards > 0),
  -- [{symbol, company, category, roles, since, committees, period_end, source_url}]
  seats      jsonb not null,
  -- [{slug, name, shared}]: people on two or more of the same boards
  colleagues jsonb not null default '[]'::jsonb,
  updated_at timestamptz not null default now()
);
create index if not exists directors_boards_idx on directors (boards desc, name);
alter table directors enable row level security;
drop policy if exists "Public can view directors" on directors;
create policy "Public can view directors" on directors for select using (true);
revoke all on directors from anon, authenticated;
grant select on directors to anon, authenticated;
