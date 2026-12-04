# Seed the labels in init-claude defaults
Append the five pairs to `DEFAULT_LABEL_PAIRS` in `init-claude/scripts/lib/label_config.sh`, after `Epic:fbca04` and in the table order. Each name contains a space, so quote each one the way `"Ready for Work:ffaa04"` already is.

Write them as literals, not by sourcing `spec_type_labels.sh`: `label_config.sh` lives under `init-claude/`, and the existing defaults are literals too. The node parity spec also checks that every pair in `SPEC_TYPE_LABEL_PAIRS` is in `DEFAULT_LABEL_PAIRS`.

If init-claude has a native counterpart of the default label list (search `core/lib` for `Epic:fbca04` / `'fbca04'` near the init-claude label code), add the same five pairs there too. If one exists, tell the node agent so its parity spec covers it.

## Files to Change
- `init-claude/scripts/lib/label_config.sh`: five new default pairs.
- The native init-claude default label list, if one exists: the same five pairs.
