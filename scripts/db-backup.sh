#!/bin/bash
set -euo pipefail

# Back up / restore the deployed Turso databases (needs `turso auth login`).
#   backup  <prod|staging>              write a SQL dump
#   restore <prod|staging> <dump.sql>   REPLACE the database with a dump
# Restore asks for the database name, backs up the current state first, and runs
# in one transaction: `turso db shell` stops at the first error and rolls back.

die() {
  echo "error: $*" >&2
  exit 1
}

usage() {
  echo "usage: npm run db-backup:backup-<prod|staging>" >&2
  echo "       npm run db-backup:restore-<prod|staging> -- <dump.sql>" >&2
  exit 2
}

# Loads a dump into memory and runs a query on it.
query_dump() {
  { cat "$1"; echo "$2"; } | sqlite3 -safe -bail :memory:
}

# A truncated or failed dump lacks the final COMMIT. A dump from before the tables of ADR-0033
# holds only `sessions`, which the app drops on its next request.
check_dump() {
  local file="$1" result count
  [[ "$(head -n 2 "${file}" | tr -d '\0')" == $'PRAGMA foreign_keys=OFF;\nBEGIN TRANSACTION;' ]] ||
    die "${file} is not a SQL dump made by db-backup:backup-*"
  [[ "$(tail -n 1 "${file}")" == 'COMMIT;' ]] || die "${file} is incomplete: no final COMMIT"
  result="$(query_dump "${file}" 'PRAGMA integrity_check;')" || die "${file} does not load into SQLite"
  [[ "${result}" == 'ok' ]] || die "${file} fails the integrity check: ${result}"
  result="$(query_dump "${file}" "SELECT count(*) FROM sqlite_master WHERE type = 'table' AND name = 'postponement';")"
  [[ "${result}" == 1 ]] ||
    die "${file} has no table postponement: it is from before the Postponement tables, and the app would delete what it holds"
  count="$(query_dump "${file}" 'SELECT count(*) FROM postponement;')"
  echo "${file}: valid, ${count} Postponements"
}

# Sets backup_file.
backup() {
  mkdir -p "${backup_dir}"
  backup_file="${backup_dir}/${db}-$(date +%Y%m%d-%H%M%S).sql"
  # Signed out, turso exits 0 without a dump, so look at the output too.
  if ! turso db shell "${db}" .dump >"${tmp}/backup.sql" || ! grep -qx 'BEGIN TRANSACTION;' "${tmp}/backup.sql"; then
    die "cannot dump ${db}; signed in? (turso auth login) $(head -n 1 "${tmp}/backup.sql")"
  fi
  check_dump "${tmp}/backup.sql" >/dev/null
  mv "${tmp}/backup.sql" "${backup_file}"
  check_dump "${backup_file}"
}

restore() {
  local file="$1" answer
  check_dump "${file}"
  echo "This REPLACES all data in the ${target} database ${db}."
  read -r -p "Type ${db} to continue: " answer || true
  [[ "${answer}" == "${db}" ]] || die "aborted, nothing changed"

  echo "Backing up the current state first:"
  backup

  {
    head -n 2 "${file}"
    { cat "${backup_file}"; echo "SELECT format('DROP %s \"%w\";', type, name) FROM sqlite_master WHERE type IN ('table', 'view') AND name NOT LIKE 'sqlite\_%' ESCAPE '\' ORDER BY type DESC;"; } |
      sqlite3 -safe -bail :memory:
    tail -n +3 "${file}"
  } >"${tmp}/restore.sql"
  turso db shell "${db}" <"${tmp}/restore.sql" ||
    die "restore failed and was rolled back; state before it: ${backup_file}"

  turso db shell "${db}" .dump >"${tmp}/after.sql" || die "restored, but cannot read ${db} back to compare"
  cmp -s "${file}" "${tmp}/after.sql" ||
    die "restored, but ${db} differs from ${file} (did the live app write meanwhile?); state before: ${backup_file}"
  echo "Restored ${db}, content identical to ${file}"
  echo "Undo: npm run db-backup:restore-${target} -- ${backup_file}"
}

[[ $# -ge 2 ]] || usage
command="$1" target="$2"
# Names as in cloudflare.config.ts (`einsatzplaan` is spelled that way).
case "${target}" in
  prod) db=einsatzplaan ;;
  staging) db=einsatzplan-staging ;;
  *) usage ;;
esac

# Dumps hold personal data: readable by the owner only.
umask 077
tmp="$(mktemp -d)"
trap 'rm -rf "${tmp}"' EXIT
# Always the main checkout: a dump in a worktree would go with the worktree.
repo="$(dirname "$(git -C "$(dirname "${BASH_SOURCE[0]}")" rev-parse --path-format=absolute --git-common-dir)")"
backup_dir="${repo}/developer-local-settings/db-backup/${target}"

case "${command}:$#" in
  backup:2) backup ;;
  restore:3)
    # npm runs scripts in the package root; INIT_CWD is where the user typed the path.
    file="$(cd "${INIT_CWD:-${PWD}}" && realpath -qe -- "$3")" || die "no such dump file: $3"
    restore "${file}"
    ;;
  *) usage ;;
esac
