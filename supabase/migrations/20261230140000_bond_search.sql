-- Company bond issuers in the site search. sync-market-data (dataset "site_index") rebuilds site_index
-- from nse_bond_issuers (_shared/site-index.ts); the insert below only fills it before that next runs.

-- One row per issuer with a bond still to be repaid. Spellings that differ in case or in "Limited" are one
-- issuer, shown as most often written. key is the name as nameKey() writes it.
create or replace view nse_bond_issuers with (security_invoker = true) as
with named as (
  select issuer, trim(regexp_replace(regexp_replace(replace(replace(replace(lower(issuer), '&amp;', ' and '), '&', ' and '), '''', ''), '[^a-z0-9]+', ' ', 'g'), '\mtier (1|one)\M', 'tier i')) as plain
  from nse_bonds
  where kind = 'company' and (matures_on is null or matures_on >= (now() at time zone 'Asia/Kolkata')::date)
), keyed as (
  select issuer, coalesce(nullif(regexp_replace(plain, '( (limited|ltd|inc|plc|corp|corporation|company|co))+$', ''), ''), plain) as key
  from named
)
select key, mode() within group (order by issuer) as issuer, count(*)::int as bonds
from keyed
where key <> ''
group by key;

revoke all on nse_bond_issuers from public, anon, authenticated;
grant select on nse_bond_issuers to anon, authenticated, service_role;

insert into site_index (kind, code, name, name_key, code_key, detail, path, size)
select 'bond', replace(key, ' ', '-'), trim(regexp_replace(issuer, '\s+', ' ', 'g')), key || ' bonds ncd', key || ' bonds ncd',
  bonds || ' company bond' || case when bonds = 1 then '' else 's' end || ' on NSE',
  -- The same words and encoding as bondSearchPath().
  '/bonds/company?q=' || replace(replace(replace(replace(replace(replace(replace(replace(replace(replace(replace(
    trim((regexp_split_to_array(issuer, '[,()*%\\"]'))[1]),
    ' ', '%20'), '&', '%26'), '#', '%23'), '+', '%2B'), '=', '%3D'), '?', '%3F'), '/', '%2F'), ':', '%3A'), ';', '%3B'), '@', '%40'), '$', '%24'),
  null
from nse_bond_issuers
on conflict (kind, code) do update set name = excluded.name, name_key = excluded.name_key, code_key = excluded.code_key,
  detail = excluded.detail, path = excluded.path, updated_at = now();
