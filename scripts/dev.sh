#!/usr/bin/env bash
# Dev server (`npm run dev` / `dev:live`): runs `tsx watch` and records the watcher's PID in
# .dev-server.pid, so teardown stops it with `kill $(cat .dev-server.pid)`. The file goes on exit.
set -euo pipefail
cd "$(dirname "${BASH_SOURCE[0]}")/.."

tsx watch --env-file-if-exists=.env src/index.ts &
pid=$!
echo "$pid" > .dev-server.pid
trap 'kill "$pid" 2>/dev/null || true; rm -f .dev-server.pid' EXIT
trap 'exit 130' INT TERM
wait "$pid"
