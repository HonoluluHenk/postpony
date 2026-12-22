#!/usr/bin/env bash
set -euo pipefail

project_root="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
image="postpony-e2e:local"
container_user="$(id -u):$(id -g)"

if [[ "$(docker info --format '{{json .SecurityOptions}}')" == *'"name=rootless"'* ]]; then
  container_user=0:0
fi

# One e2e run per machine: parallel worktrees queue here. The lock sits on fd 9, which
# `exec docker run` inherits, so it is held until the run ends and released on any exit.
exec 9>"${XDG_RUNTIME_DIR:-/tmp}/postpony-e2e.lock"
flock --nonblock 9 || { echo "waiting for the e2e lock…"; flock 9; }

docker build --pull --tag "$image" --file "$project_root/Dockerfile.e2e" "$project_root"

# No network: tests run offline, and a resolver that never answers the IPv6 lookup of
# game-scheduler.localhost cost Playwright 10 s per request and 20 s at start.
exec docker run --rm \
  --network none \
  --add-host game-scheduler.localhost:127.0.0.1 \
  --user "$container_user" \
  --workdir /workspace \
  --env APP_HOSTNAME=game-scheduler.localhost \
  --env APP_PORT=3001 \
  --env E2E_APP_PORT=3001 \
  --env APP_USE_FIXTURES=true \
  --env APP_CLICK_TT_FIXTURES_DIR=/workspace/src/lib/__fixtures__ \
  --env APP_TLS_ENABLED=true \
  --env APP_TLS_CERT_DIR=/opt/postpony-e2e-certs \
  --env APP_DB_URL=file:/tmp/postpony-e2e.db \
  --env E2E_IGNORE_HTTPS_ERRORS=false \
  --env TZ=UTC \
  --env LANG=C.UTF-8 \
  --env LC_ALL=C.UTF-8 \
  --env NODE_EXTRA_CA_CERTS=/opt/postpony-e2e-certs/rootCA.pem \
  --env PLAYWRIGHT_BROWSERS_PATH=/ms-playwright \
  --mount "type=bind,source=$project_root,target=/workspace" \
  --mount type=volume,target=/workspace/node_modules \
  "$image" "$@"
