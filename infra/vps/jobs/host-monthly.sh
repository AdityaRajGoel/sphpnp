#!/usr/bin/env bash
# Monthly datasets from AMFI (category flows, SIP), NSDL (FPI by asset class) and CDSL (demat
# accounts) into the local sync-monthly-data. Node on the host: AMFI's workbooks are decoded
# with @e965/xlsx (npm ci when deps change) and NSDL refuses the edge runtime.
# Then the figures regulators publish about listed companies: insurers' premium and banks' cards.
# `host-monthly.sh --backfill` loads 25 months of AMFI, three years of FPI and 32 months of those once.
set -euo pipefail
cd /opt/sphpnp/app
export SUPABASE_ANON_KEY=$(grep '^ANON_KEY=' /opt/supabase/.env | cut -d= -f2-)
export MARKET_SYNC_SECRET=$(grep '^SYNC_SECRET=' /opt/supabase/functions.env | cut -d= -f2-)
export SYNC_URL="http://127.0.0.1:8000/functions/v1/sync-monthly-data"
mkdir -p /var/log/sphpnp-sync
failed=0
for script in host-monthly-data host-company-indicators; do
  node --experimental-strip-types "scripts/$script.mts" "$@" 2>&1 \
    | sed "s/^/$(date '+%F %T') host-monthly /" | cut -c1-900 >> "/var/log/sphpnp-sync/$(date +%F).log" || failed=1
done
exit "$failed"
