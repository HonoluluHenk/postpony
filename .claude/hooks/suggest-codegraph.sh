#!/usr/bin/env bash
# PreToolUse hook (Bash): a recursive text search in a checkout with a CodeGraph index gets
# a one-line hint to ask CodeGraph. It never blocks: the command runs either way.
# Silent when every search names its paths and all of them are docs, tickets or config.
command -v jq >/dev/null || exit 0
input=$(cat)
cwd=$(jq -r '.cwd // empty' <<<"$input")
root=$(git -C "${cwd:-.}" rev-parse --show-toplevel 2>/dev/null) || exit 0
[ -d "$root/.codegraph" ] || exit 0
command=$(jq -r '.tool_input.command // empty' <<<"$input")
search='(^|[;&|(]|[[:space:]])(git([[:space:]]+-C[[:space:]]+[^[:space:]]+)?[[:space:]]+grep|rg|grep[[:space:]]+(-[^[:space:]]+[[:space:]]+)*(-[a-zA-Z]*[rR][a-zA-Z]*|--recursive))[[:space:]]'
[[ "$command" =~ $search ]] || exit 0

# True when the arguments of one search ($@) name paths, and only text files.
# ponytail: no shell parser; an option with a separate value (-A 3) or a revision without
# `--` reads as a path and shows the hint. Upgrade: a real tokenizer.
only_text_paths() {
  local arg pattern_seen='' paths=0 args="$*"
  # Everything after `--` is a path.
  if [[ " $args " == *' -- '* ]]; then
    args=${args#*-- }
    pattern_seen=1
  fi
  set -f
  for arg in $args; do
    case "$arg" in
      ':!'* | [0-9]'>'* | '>'*) continue ;;
      -*) continue ;;
    esac
    [ -n "$pattern_seen" ] || { pattern_seen=1; continue; }
    case "$arg" in
      .scratch* | */.scratch* | docs | docs/* | */docs/* | openspec* | .agents* | .claude* | */.claude/* | .github* | *.md | *.json | *.yml | *.yaml | *.toml) paths=$((paths + 1)) ;;
      *) return 1 ;;
    esac
  done
  [ "$paths" -gt 0 ]
}

# Unquote plain paths, blank every other quoted string, so a `|` in a pattern splits nothing.
plain=$(tr '\n' ';' <<<"$command" | sed -E \
  -e "s/'([][A-Za-z0-9_.\/*:!~-]+)'/\1/g" -e 's/"([][A-Za-z0-9_.\/*:!~-]+)"/\1/g' \
  -e "s/'[^']*'/QUOTED/g" -e 's/"[^"]*"/QUOTED/g')
code_search=''
while IFS= read -r segment; do
  [[ "$segment " =~ $search ]] || continue
  only_text_paths "${segment#*"${BASH_REMATCH[0]}"}" || code_search=1
done < <(tr '|;&()' '\n' <<<"$plain")
[ -n "$code_search" ] || exit 0

jq -n '{hookSpecificOutput: {hookEventName: "PreToolUse", additionalContext:
  "Looking for code (a symbol, its callers, how something works)? Ask codegraph_explore first, with projectPath = the checkout you work in; it returns the source and the call paths in one call. Text search fits docs, config and literal strings."}}'
