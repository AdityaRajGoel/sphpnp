-- Lenders and railway companies were filed under "Defence" by the hand-kept list in
-- fetch-screener-data, and five makers of warships and military electronics were not. The list and
-- _shared/universe.ts now say so; this puts the stored rows right before the next refresh does.
update screener_stocks s set sector = v.sector
from (values
  ('RECLTD', 'NBFC'), ('PFC', 'NBFC'), ('IRFC', 'NBFC'),
  ('RVNL', 'Infra'), ('IRCON', 'Infra'), ('CONCOR', 'Infra'), ('BHEL', 'Infra'), ('DELHIVERY', 'Infra'),
  ('GRSE', 'Defence'), ('DATAPATTNS', 'Defence'), ('ASTRAMICRO', 'Defence'), ('PARAS', 'Defence'), ('ZENTEC', 'Defence')
) as v(symbol, sector)
where s.symbol = v.symbol and s.sector is distinct from v.sector;
