# shellcheck shell=bash
# Pure classification of a release PR's checks for scripts/release.sh: no gh
# call, no globals. Meant to be sourced, not run.
#
# Globals read:  none
# Globals set:   none
# Functions used from other files: none

# classify_line <kind> <name> <status> <result>: prints red, pending or green
# for one check run (kind "check") or commit status (kind "status"). A commit
# status carries its state in <result>. A missing field is "-".
classify_line() {
  local kind="$1" name="$2" status="$3" result="$4"

  case "$kind" in
    check)
      if [[ "$status" != "COMPLETED" ]]; then
        echo pending
        return 0
      fi
      ;;
    status)
      if [[ "$result" == "PENDING" || "$result" == "EXPECTED" ]]; then
        echo pending
        return 0
      fi
      ;;
    *)
      echo red
      return 0
      ;;
  esac

  case "$result" in
    SUCCESS) echo green ;;
    NEUTRAL | SKIPPED)
      # The required check has to run and pass.
      if [[ "$kind" == "check" && "$name" == "test" ]]; then
        echo red
      else
        echo green
      fi
      ;;
    *) echo red ;;
  esac
}

# Reads tab-separated "kind name status result" lines on stdin and prints red,
# pending or green. Codacy checks are ignored. Green needs the "test" check run.
classify_checks() {
  local kind name status result
  local red=0 pending=0 required=0

  while IFS=$'\t' read -r kind name status result || [[ -n "$kind" ]]; do
    [[ -n "$kind" ]] || continue
    [[ "$name" != Codacy* ]] || continue

    case "$(classify_line "$kind" "$name" "$status" "$result")" in
      red) red=1 ;;
      pending) pending=1 ;;
    esac
    if [[ "$kind" == "check" && "$name" == "test" ]]; then
      required=1
    fi
  done

  if [[ $red -eq 1 ]]; then
    echo red
  elif [[ $pending -eq 1 || $required -eq 0 ]]; then
    echo pending
  else
    echo green
  fi
}
