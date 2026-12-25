#!/usr/bin/env bash
# PreToolUse hook (Bash): a recursive text search in a checkout with a CodeGraph index gets
# a one-line hint to ask CodeGraph. It never blocks: the command runs either way.
command -v jq >/dev/null || exit 0
input=$(cat)
cwd=$(jq -r '.cwd // empty' <<<"$input")
root=$(git -C "${cwd:-.}" rev-parse --show-toplevel 2>/dev/null) || exit 0
[ -d "$root/.codegraph" ] || exit 0
command=$(jq -r '.tool_input.command // empty' <<<"$input")
search='(^|[;&|(]|[[:space:]])(git([[:space:]]+-C[[:space:]]+[^[:space:]]+)?[[:space:]]+grep|rg|grep[[:space:]]+(-[^[:space:]]+[[:space:]]+)*(-[a-zA-Z]*[rR][a-zA-Z]*|--recursive))[[:space:]]'
[[ "$command" =~ $search ]] || exit 0
jq -n '{hookSpecificOutput: {hookEventName: "PreToolUse", additionalContext:
  "Looking for code (a symbol, its callers, how something works)? Ask codegraph_explore first, with projectPath = the checkout you work in; it returns the source and the call paths in one call. Text search fits docs, config and literal strings."}}'
