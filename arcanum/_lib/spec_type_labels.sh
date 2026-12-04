# shellcheck shell=bash
# Spec-type label list for Arcanum skills.
#
# This file is meant to be SOURCED, not executed directly.
#
# Bash counterpart of core/lib/utils/spec-hub/SpecTypeLabels.js. The two
# lists must stay identical (same names, colours and order); a jasmine
# parity spec sources this file and compares SPEC_TYPE_LABEL_PAIRS against
# SpecTypeLabels.TYPES.
#
# These five labels are NOT pipeline tags and must not be added to tags.sh.
#
# Guard against double-sourcing:
[[ -n "${_LIB_SPEC_TYPE_LABELS_LOADED:-}" ]] && return 0
_LIB_SPEC_TYPE_LABELS_LOADED=1

# "<name>:<colour>" pairs (same format as label_config.sh), in table order:
#   generation, enhancement, implementation_split, implementation, fold.
SPEC_TYPE_LABEL_PAIRS=(
  "Spec Generation:055961"
  "Spec Enhancement:0e7c86"
  "Spec Split:1a9aa6"
  "Spec Implementation:5fc4cf"
  "Spec Fold:a5e3e9"
)

# _is_spec_type_label <name>
#   Returns 0 when <name> matches one of the five spec-type label names,
#   ignoring case; returns 1 otherwise. Prints nothing.
_is_spec_type_label() {
  local name pair pair_name
  name=$(printf '%s' "${1:-}" | tr '[:upper:]' '[:lower:]')
  for pair in "${SPEC_TYPE_LABEL_PAIRS[@]}"; do
    pair_name=$(printf '%s' "${pair%%:*}" | tr '[:upper:]' '[:lower:]')
    if [[ "$name" == "$pair_name" ]]; then
      return 0
    fi
  done
  return 1
}
