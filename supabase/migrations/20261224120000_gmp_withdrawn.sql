-- SEBI's advisory of 16 Dec 2026 (HO/49/14/17(50)2026-CFD-POD1/I/28018/2026), sent
-- to every NSE member on 23 Dec 2026, tells registered intermediaries and the agents
-- acting for them not to publish grey market premium "and any related information".
--
-- Replaces 20261211120000_gmp_public_with_warning.sql. Nobody but the service role can
-- read the stored readings now, listed issues included: not the anon key in the website
-- bundle, not fetch-ipos (which reads with it), not the MCP reader (which inherits anon).
-- No row is deleted, and none has been added since 24 Dec 2026.

drop policy if exists "IPO GMP snapshots are publicly readable" on public.ipo_gmp_snapshots;
drop policy if exists "Listed IPOs' GMP snapshots are publicly readable" on public.ipo_gmp_snapshots;

revoke all on public.ipo_gmp_snapshots from anon, authenticated;

-- Stored press headlines about grey market premium. The pages never show them, but the
-- public API serves the column. "EU GMP certificate" (good manufacturing practice) stays.
update public.ipos i
set news = (
  select coalesce(jsonb_agg(n.item order by n.position), '[]'::jsonb)
  from jsonb_array_elements(i.news) with ordinality as n(item, position)
  where not (
    regexp_replace(n.item ->> 'title', '\m(WHO|EU|UK|US|USFDA)[ -]*GMP\M|\mGMP[ -]+(certif|complian|inspect|audit|accredit)', ' ', 'gi')
      ~* '\mGMP\M|\mgr[ea]y[ -]?market\M'
  )
)
where jsonb_typeof(i.news) = 'array' and i.news::text ~* '\mGMP\M|\mgr[ea]y[ -]?market\M';
