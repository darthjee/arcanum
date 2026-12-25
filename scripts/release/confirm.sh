# shellcheck shell=bash
# The yes/no prompt of scripts/release.sh, read from stdin. No /dev/tty: this
# is a developer script. Meant to be sourced, not run.
#
# Globals read:  ASSUME_YES (args.sh)
# Globals set:   none
# Functions used from other files: none

# confirm <question>: returns 0 when ASSUME_YES is 1. Otherwise prints the
# question, reads one line and returns 0 only for y or yes, in any case. An
# empty line, anything else or the end of the input returns 1.
confirm() {
  local answer=""
  [[ "$ASSUME_YES" -ne 1 ]] || return 0

  printf '%s [y/N] ' "$1"
  if ! IFS= read -r answer; then
    echo
    return 1
  fi
  # A terminal echoes the newline; piped input does not.
  [[ -t 0 ]] || echo

  case "$answer" in
    [yY] | [yY][eE][sS]) return 0 ;;
    *) return 1 ;;
  esac
}
