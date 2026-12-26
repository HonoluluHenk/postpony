#!/usr/bin/env bash
# Dev server (`npm run dev` / `dev:live`): runs `tsx watch` and records the watcher's PID in
# .dev-server.pid, so teardown stops it with `kill $(cat .dev-server.pid)`. The file goes on exit.
set -euo pipefail
cd "$(dirname "${BASH_SOURCE[0]}")/.."

# Names the commit in the page's version, unless the shell or .env sets APP_COMMIT. Read once:
# restart after a commit. Without git the commit is not known, and the server still starts.
if [[ -z "${APP_COMMIT+set}" ]] && ! grep -qs '^APP_COMMIT=' .env; then
  APP_COMMIT="$(git rev-parse --quiet --verify HEAD 2>/dev/null || true)"
  export APP_COMMIT
fi

tsx watch --env-file-if-exists=.env src/index.ts &
pid=$!
echo "$pid" > .dev-server.pid
trap 'kill "$pid" 2>/dev/null || true; rm -f .dev-server.pid' EXIT
trap 'exit 130' INT TERM
wait "$pid"
