# Spec hub pointer factory and SpecHubPointer

Move `pointer`, `body`, `matchOf`, `FLAT_HUB` and `DIR_HUB` into a new factory, then split the spec (453 lines). Step 02 reuses `pointer`.

## Files to Change
- `spec/support/factories/specHubPointer.js` — new: the helpers and constants above.
- `spec/lib/utils/spec-hub/SpecHubPointer_spec.js` — removed.
- `spec/lib/utils/spec-hub/SpecHubPointer/parse_format_spec.js` — `.parse`: Format and Value rules.
- `spec/lib/utils/spec-hub/SpecHubPointer/parse_placement_spec.js` — `.parse`: Validation and Placement.
- `spec/lib/utils/spec-hub/SpecHubPointer/parse_fences_spec.js` — `.parse`: Parser (fences).
- `spec/lib/utils/spec-hub/SpecHubPointer/format_insert_spec.js` — `.format` and `.insert` (with `expectCanonical`).
