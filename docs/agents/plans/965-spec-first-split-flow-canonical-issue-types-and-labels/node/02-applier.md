# Type-label applier
Create `core/lib/utils/spec-hub/SpecTypeLabelApplier.js`, a class that #960's post-push step calls to put a type label on a freshly pushed sub-issue.

- Constructor: `{ execFileAsync = promisify(execFile) } = {}`, like `LabelApplicator`.
- `async apply(issueId, type, repoRef)`:
  1. Resolve the canonical name and colour with `SpecTypeLabels.labelFor(type)` / `colorFor(type)`. An unknown type throws before any `gh` call.
  2. Fetch the repo's labels **once per applier instance**: `gh label list -R <repoRef> --limit 1000 --json name -q '.[].name'`. Cache the result on the instance, so a batch of sub-issues from one split costs a single list call.
  3. If a label matches the name, ignoring case, use **its existing spelling**. Never call `gh label edit`. Otherwise run `gh label create <name> -R <repoRef> --color <colour>` and add the name to the cache.
  4. `gh issue edit <issueId> -R <repoRef> --add-label <resolved name>`. Adding a label the issue already has succeeds in `gh`, so a re-run is idempotent.
  5. Return `{ label: <resolved name>, created: <boolean> }`.
- Errors: unlike `LabelApplicator`, this does **not** swallow `gh` failures. A failed list, create or edit rejects with an `Error` that names the step, the label and the issue, so the caller (#960) decides; its post-push step is re-runnable. Arguments are always passed as argv arrays, never through a shell.

Add `core/spec/lib/utils/spec-hub/SpecTypeLabelApplier_spec.js`, using an injected fake `execFileAsync` that records its calls. Cover:
- a missing label: one `label list`, one `label create` with the canonical colour, then `issue edit`, and `created: true`;
- an existing label with different case: no `label create`, no `label edit`, and `issue edit` uses the existing spelling;
- two `apply` calls on one instance make only one `label list` call, and the second call does not create the label again;
- an unknown type throws before any `gh` call;
- a failing `label list`, `label create` or `issue edit` rejects with a message naming the step.

## Files to Change
- `core/lib/utils/spec-hub/SpecTypeLabelApplier.js`: new applier.
- `core/spec/lib/utils/spec-hub/SpecTypeLabelApplier_spec.js`: new spec.
