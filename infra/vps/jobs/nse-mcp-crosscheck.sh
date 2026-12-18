#!/usr/bin/env bash
# Nightly: verify the latest day's equity closes against NSE's MCP and correct what
# disagrees or is missing (scripts/nse-mcp-crosscheck.mts). NSE's terms allow the MCP for
# information only, so it checks our data rather than feeding the site directly.
set -euo pipefail
umask 022
cd /opt/sphpnp/app
export SUPABASE_SERVICE_ROLE_KEY=$(grep '^SERVICE_ROLE_KEY=' /opt/supabase/.env | cut -d= -f2-)
mkdir -p /var/log/sphpnp-sync
node --experimental-strip-types --no-warnings scripts/nse-mcp-crosscheck.mts 2>&1 \
  | sed "s/^/$(date '+%F %T') nse-mcp-crosscheck /" | cut -c1-900 >> "/var/log/sphpnp-sync/$(date +%F).log"
