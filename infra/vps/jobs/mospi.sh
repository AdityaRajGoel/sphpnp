#!/usr/bin/env bash
# MoSPI: headline CPI, IIP and WPI into sync-market-data, then GDP, prices, output and jobs in
# detail into sync-economy. Node, not Deno: MoSPI's API needs legacy TLS renegotiation.
set -euo pipefail
cd /opt/sphpnp/app
export SUPABASE_ANON_KEY=$(grep '^ANON_KEY=' /opt/supabase/.env | cut -d= -f2-)
export SYNC_SECRET=$(grep '^SYNC_SECRET=' /opt/supabase/functions.env | cut -d= -f2-)
FUNCTIONS=http://127.0.0.1:8000/functions/v1
mkdir -p /var/log/sphpnp-sync
log() { sed "s/^/$(date '+%F %T') $1 /" | cut -c1-900 >> "/var/log/sphpnp-sync/$(date +%F).log"; }
status=0
SYNC_URL="$FUNCTIONS/sync-market-data" node --experimental-strip-types scripts/mospi-collect.mts 2>&1 | log mospi || status=1
SYNC_URL="$FUNCTIONS/sync-economy" timeout 600 node --experimental-strip-types scripts/india-economy.mts 2>&1 | log india-economy || status=1
exit "$status"
