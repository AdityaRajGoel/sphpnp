#!/usr/bin/env bash
# BSE company profiles (about, directors, registrar, auditors, website) for every tracked stock,
# fetched from this host with Node (BSE's CDN refuses the edge runtime) and written by the
# sync-company-profile function. The function plans only stocks not checked in 7 days, so this
# runs daily and does real work once a week - see scripts/host-company-profile.mts.
set -euo pipefail
cd /opt/sphpnp/app
export SUPABASE_ANON_KEY=$(grep '^ANON_KEY=' /opt/supabase/.env | cut -d= -f2-)
export SYNC_SECRET=$(grep '^SYNC_SECRET=' /opt/supabase/functions.env | cut -d= -f2-)
mkdir -p /var/log/sphpnp-sync
node --experimental-strip-types --no-warnings scripts/host-company-profile.mts 2>&1 \
  | sed "s/^/$(date '+%F %T') host-company-profile /" | cut -c1-900 >> "/var/log/sphpnp-sync/$(date +%F).log"
