#!/usr/bin/env bash
# PostToolUse hook (Edit|Write): format the edited file with the Prettier of the checkout
# (main checkout or worktree) that holds it, from that checkout's root, so its config and
# ignore file apply. Never downloads: no npx, only an installed node_modules/.bin/prettier.
# Exit 0: formatted, ignored, unknown type, outside a checkout, no Prettier installed, or
# jq/node missing from PATH (one note on stderr).
# Exit 2: Prettier refused the file; its message reaches Claude on stderr, the edit stays.
for tool in jq node; do
  command -v "$tool" >/dev/null || { echo "format hook: $tool not on PATH, edit left unformatted" >&2; exit 0; }
done
file=$(jq -r '.tool_input.file_path // empty') || exit 0
[ -f "$file" ] || exit 0
root=$(git -C "$(dirname "$file")" rev-parse --show-toplevel 2>/dev/null) || exit 0
prettier="$root/node_modules/.bin/prettier"
[ -x "$prettier" ] || exit 0
cd "$root" || exit 0
"$prettier" --write --ignore-unknown --log-level warn "$file" >&2 || exit 2
