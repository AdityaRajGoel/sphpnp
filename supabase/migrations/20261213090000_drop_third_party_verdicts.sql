-- Compliance (13 Dec 2026): the site no longer republishes screener.in's own
-- text. Its machine-generated pros and cons were verdicts on each company in
-- that site's words, and the "about" blurb is its editorial copy. The sync
-- stopped storing them; this removes what is already stored.
update public.stock_profiles
set screener = screener - 'pros' - 'cons' - 'about'
where screener ?| array['pros', 'cons', 'about'];
