# SpecTypeLabels registry
Create `core/lib/utils/spec-hub/SpecTypeLabels.js`, next to `SpecHubPointer.js`, in the same JSDoc-heavy style. It is the single Node source of truth for the five spec type labels. The `reentrancy.md` mode trigger (#967), the fold-label check (#968) and the split's post-push labelling (#960) will all read it.

- `static TYPES`: a frozen array of frozen `{ type, name, color }` objects, in the table order from [plan.md](../plan.md#shared-contracts).
- `static labelFor(type)` / `static colorFor(type)`: look the type key up in `TYPES`, and throw an `Error` naming the unknown key when it is not found.
- `static isTypeLabel(name)`: trims the name, then compares it with every `name` in `TYPES`, ignoring case. A non-string input returns `false`.
- `static typesOf(labels)`: returns the type key of each `TYPES` entry that has a matching label in `labels`, compared the same way as `isTypeLabel`. The result follows the order of `TYPES` and holds no duplicates.

Add `core/spec/lib/utils/spec-hub/SpecTypeLabels_spec.js`, which covers:
- the exact table (names, colours, order);
- `labelFor` / `colorFor` for every key, and the throw on an unknown key;
- `isTypeLabel` with exact case, other casing, surrounding whitespace, a non-type label (`Split`, `enhancement`, `Epic`) and a non-string;
- `typesOf` with mixed labels, duplicates, different casing and an empty input.

## Files to Change
- `core/lib/utils/spec-hub/SpecTypeLabels.js`: new registry.
- `core/spec/lib/utils/spec-hub/SpecTypeLabels_spec.js`: new spec.
