#!/usr/bin/env bash
# Prints the name of the Blood Browser image, building it first when this release is not there yet.
# Prints nothing and fails when it cannot be built: the jobs then use Chromium.
set -euo pipefail
DIR=/opt/sphpnp/app/infra/vps/blood
IMAGE="sphpnp-blood:$(grep -oP '^ARG VERSION=\K.+' "$DIR/Dockerfile")"
docker image inspect "$IMAGE" > /dev/null 2>&1 || timeout 240 docker build -q -t "$IMAGE" "$DIR" > /dev/null 2>&1 < /dev/null
docker image inspect "$IMAGE" > /dev/null 2>&1 && echo "$IMAGE"
