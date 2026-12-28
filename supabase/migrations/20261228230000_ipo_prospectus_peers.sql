-- The listed companies an IPO compares itself with, from the "accounting ratios" table of its
-- prospectus: { "rows": [{ "name", "own", "symbol", "revenue", "price", "eps", "pe", "ronw", "nav" }],
-- "left": 0 } (ProspectusPeers in _shared/prospectus-peers.ts). Revenue in rupees, the rest as
-- printed. "left" counts companies whose figures could not be trusted and are not in the list.
alter table ipo_company_facts add column if not exists peers jsonb not null default '{"rows": [], "left": 0}';
