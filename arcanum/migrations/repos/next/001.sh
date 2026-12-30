#!/usr/bin/env bash
# Migration 001 (next): no-op seed for the release that first reads the
# shared global config file. Moves no values; running it only advances the
# global migrations pointer, which lets an older CLI notice a newer
# account. See 001.md for a human-readable summary.
#
# Usage: 001.sh config
#        001.sh run

set -euo pipefail

cmd_config() {
  echo '{"skippable": true}'
}

case "${1:-}" in
  config) cmd_config ;;
  run) ;;
  *)
    echo "Usage: $0 {config|run}" >&2
    exit 1
    ;;
esac
