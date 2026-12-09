#!/usr/bin/env bash
set -euo pipefail
payload=$(cat)
command_text=$(jq -r '.tool_input.command // empty' <<<"$payload")
if [[ "$command_text" == *"--env prod"* || "$command_text" == *"prod.db"* ]]; then
  echo 'Zablokowano operację na środowisku chronionym.' >&2; exit 2
fi
exit 0
