-- What the money an IPO raises is for, and what the issue itself costs, from its prospectus.
-- { "uses": [{ "label", "amount" }], "expenses": [...] }, amounts in rupees (ProspectusMoney in
-- _shared/prospectus-money.ts). A list is stored only when it adds up to the total printed under it.
alter table ipo_company_facts add column if not exists money jsonb not null default '{"uses": [], "expenses": []}';
