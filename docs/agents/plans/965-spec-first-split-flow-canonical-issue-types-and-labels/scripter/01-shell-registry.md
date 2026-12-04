# Bash type-label list
Create `arcanum/_lib/spec_type_labels.sh`. It is a library that other scripts source; nothing executes it directly. Follow the style of `arcanum/_lib/tags.sh`: a header comment that names the Node counterpart (`core/lib/utils/spec-hub/SpecTypeLabels.js`) and the parity spec that keeps the two in sync.

It defines:
- `SPEC_TYPE_LABEL_PAIRS=( "Spec Generation:055961" "Spec Enhancement:0e7c86" "Spec Split:1a9aa6" "Spec Implementation:5fc4cf" "Spec Fold:a5e3e9" )`, in this exact order.
- `_is_spec_type_label <name>`: loops over the pairs, takes the part before the first `:`, and compares it ignoring case (lower-case both sides with `tr`, because the target is bash 3.2 on macOS, so no `${var,,}`). It returns 0 on a match and 1 otherwise, and never prints anything.

The file must be safe to source under `set -euo pipefail`. Do not add `set -e` to the file itself.

## Files to Change
- `arcanum/_lib/spec_type_labels.sh`: new; the bash list and the matching function.
