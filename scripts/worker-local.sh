#!/bin/bash
set -euo pipefail

# Local Cloudflare Worker helpers. Ports come from the environment, then .env
# (per worktree, see scripts/setup-worktree.sh), then the defaults below.
#   db     run an ephemeral `turso dev` on WORKER_DEV_DB_PORT (npm run db:dev)
#   smoke  build the Worker in development mode, run it with `vite preview`
#          against an ephemeral `turso dev`, and check what visitors get and
#          what the database refuses
#          (npm run worker:smoke; CI runs it before every deploy)

cd "$(dirname "${BASH_SOURCE[0]}")/.."

env_or_dotenv() {
  local value="${!1:-}"
  [[ -n "${value}" ]] || value="$(sed -n "s/^$1=//p" .env 2>/dev/null | tail -n1)"
  printf '%s' "${value:-$2}"
}

export WORKER_DEV_PORT WORKER_DEV_DB_PORT
WORKER_DEV_PORT="$(env_or_dotenv WORKER_DEV_PORT 8787)"
WORKER_DEV_DB_PORT="$(env_or_dotenv WORKER_DEV_DB_PORT 8080)"

port_busy() {
  (echo >"/dev/tcp/127.0.0.1/$1") 2>/dev/null
}

smoke() {
  local port
  for port in "${WORKER_DEV_PORT}" "${WORKER_DEV_DB_PORT}"; do
    if port_busy "${port}"; then
      echo "error: port ${port} is in use; stop that server or export another WORKER_DEV_PORT / WORKER_DEV_DB_PORT" >&2
      exit 1
    fi
  done

  # Globals, not locals: the EXIT trap runs after smoke() has returned.
  logs="$(mktemp -d)"
  pids=()
  # Each server runs in its own process group so the whole tree stops.
  trap 'for pid in "${pids[@]}"; do kill -- "-${pid}" 2>/dev/null || true; done; rm -rf "${logs}"' EXIT

  cf build --mode development >"${logs}/build.log" 2>&1 || {
    cat "${logs}/build.log" >&2
    exit 1
  }

  setsid turso dev --port "${WORKER_DEV_DB_PORT}" >"${logs}/db.log" 2>&1 &
  pids+=($!)
  # Empty token: the local sqld takes none (and this silences the missing-secret warning).
  TURSO_DB_AUTH_TOKEN='' setsid node_modules/.bin/vite preview --mode development >"${logs}/preview.log" 2>&1 &
  pids+=($!)

  local base="http://127.0.0.1:${WORKER_DEV_PORT}" i
  for i in $(seq 1 60); do
    curl -s -o /dev/null "${base}/robots.txt" && break
    if [[ "${i}" == 60 ]]; then
      echo "error: Worker preview did not answer on ${base}" >&2
      cat "${logs}/preview.log" "${logs}/db.log" >&2
      exit 1
    fi
    sleep 1
  done

  local failures=0
  check() {
    local path="$1" status="$2" type="$3" cookie="${4:-}" got
    local -a extra=()
    [[ -z "${cookie}" ]] || extra=(--cookie "${cookie}")
    got="$(curl -s -o /dev/null -w '%{http_code} %{content_type}' "${extra[@]}" "${base}${path}")"
    if [[ "${got}" == "${status} ${type}"* ]]; then
      echo "ok    ${path}${cookie:+ (cookie ${cookie})} -> ${got}"
    else
      echo "FAIL  ${path}${cookie:+ (cookie ${cookie})} -> ${got} (want ${status} ${type})" >&2
      failures=$((failures + 1))
    fi
  }

  check / 200 text/html
  check /robots.txt 200 text/plain
  check /assets/css/style.css 200 text/css
  # Spec files stay out of Workers Assets (src/public/.assetsignore).
  check /assets/js/ui.spec.js 404 text/plain
  # The app renders its own 404 page; Workers Assets must not replace it.
  check '/join/does-not-exist/home?token=x' 404 text/html
  # The e2e test clock is Node-only (ADR-0034): the Worker ignores its cookie. With the
  # test clock wired, this malformed value would answer 400.
  check / 200 text/html 'postpony-test-now=not-an-instant'

  # The start page names this build (src/lib/app-version.ts): a -dev version with its commit,
  # a release by its number alone. `<` closes the match: a release label must end there.
  local version commit label page
  version="$(node -p "require('./package.json').version")"
  label="v${version}"
  if [[ "${version}" == *-dev ]]; then
    commit="$(git rev-parse HEAD)"
    label+=" (${commit:0:7})"
  fi
  page="$(curl -s "${base}/")"
  if [[ "${page}" == *">${label}</span>"* && "${page}" == *">${label}</a>"* ]]; then
    echo "ok    / shows version ${label} in header and footer"
  else
    echo "FAIL  / does not show version ${label} in header and footer" >&2
    failures=$((failures + 1))
  fi

  # What the store relies on the database to refuse, over HTTP as on Turso. The page
  # requests above made the Worker migrate this database.
  node_modules/.bin/tsx scripts/smoke-db.ts "http://127.0.0.1:${WORKER_DEV_DB_PORT}" || failures=$((failures + 1))

  # pino is Node-only and must stay external (vite.config.ts).
  if compgen -G '.cloudflare/output/v1/workers/default/bundle/assets/pino-*' >/dev/null; then
    echo "FAIL  pino is bundled into the Worker" >&2
    failures=$((failures + 1))
  else
    echo "ok    pino not bundled"
  fi

  # Nor is the test clock (src/test-clock.ts): its cookie name must not appear in the bundle
  # (so no bundled text, a config doc included, may name it).
  if grep -rqF 'postpony-test-now' .cloudflare/output/v1/workers/default/bundle; then
    echo "FAIL  the e2e test clock is bundled into the Worker" >&2
    failures=$((failures + 1))
  else
    echo "ok    test clock not bundled"
  fi

  # Nor is the fixture source of Fixture Mode (src/lib/click-tt-fixture-source.ts, ADR-0036):
  # its e2e error marker must not appear in the bundle (so no bundled text, a config doc
  # included, may name it).
  if grep -rqF 'E2E_ERROR' .cloudflare/output/v1/workers/default/bundle; then
    echo "FAIL  the fixture source is bundled into the Worker" >&2
    failures=$((failures + 1))
  else
    echo "ok    fixture source not bundled"
  fi

  if ((failures > 0)); then
    echo "--- preview log ---" >&2
    cat "${logs}/preview.log" >&2
    exit 1
  fi
}

case "${1:-}" in
  db) exec turso dev --port "${WORKER_DEV_DB_PORT}" ;;
  smoke) smoke ;;
  *)
    echo "usage: $0 db|smoke" >&2
    exit 2
    ;;
esac
