#!/usr/bin/env bash
# PreToolUse hook (Bash): a shell command that rewrites a file in place gets a one-line hint
# to use Edit or Write (CLAUDE.md, "Edit with the edit tools"). It never blocks.
# Silent for a bulk change: a shell loop, xargs, or a script that collects files by glob.
# ponytail: text match on the command, no parser; a script writing outside the repo, or a
# script file run by name, is misjudged. Upgrade: compare `git status` before and after.
command -v jq >/dev/null || exit 0
command=$(jq -r '.tool_input.command // empty')
in_place='(^|[;&|(]|[[:space:]])(sed|perl)[[:space:]]+([^;&|]*[[:space:]])?(-[a-zA-Z]*i|--in-place)'
script_write="python3?[[:space:]].*(open\([^)]*,[[:space:]]*['\"][wa]|write_text\()"
[[ "$command" =~ $in_place || "$command" =~ $script_write ]] || exit 0
bulk='(^|[[:space:];])(xargs|do)[[:space:]]|glob\(|os\.walk|ls-files'
[[ "$command" =~ $bulk ]] && exit 0
jq -n '{hookSpecificOutput: {hookEventName: "PreToolUse", additionalContext:
  "Changing one file, or a few by hand? Use Edit or Write: a missing or ambiguous match fails loudly and the user sees the diff. A shell script fits one mechanical change across many files, with the match count of each replacement asserted."}}'
