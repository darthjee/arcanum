# Add the Spec Generation exemption to SpecPreflight

Modify `SpecPreflight#inspect` (`core/lib/commands/shared/SpecPreflight.js`) so that, right where it currently returns early on `result.state === 'not_ready'`:

```js
if (result.state === 'not_ready') {
  return { verdict: 'not_ready', summary: SpecPreflight.#notReady(result, invalidDetail), result, plan: null };
}
```

it first checks whether this exact case is exempt, using the already-fetched `issue` (from `client.getIssue(issueId)`, a few lines above):

- `result.reason === 'missing'`
- `result.evidence[result.hub].history === 'none'`
- the issue carries the `Spec Generation` label: `(issue.labels ?? []).some((label) => label.name === 'Spec Generation')` — `getIssue` returns the raw GitHub issue object, so `labels` is an array of `{ name, color, ... }`.

Add a small named private static helper for the condition, e.g.:

```js
static #isExemptGeneration(result, issue) {
  return result.reason === 'missing'
    && result.evidence[result.hub]?.history === 'none'
    && (issue.labels ?? []).some((label) => label.name === GENERATION_LABEL);
}
```

Define `GENERATION_LABEL = 'Spec Generation'` as a module-level constant next to the existing `KEY_PREFIX`/`ID_PATTERN` constants — not a magic string inline.

When the helper returns `true`, skip the `not_ready` early return and return the `ok` shape directly, without reading the plan (there is nothing to read, same reasoning as the existing `not_ready` path — do not call `this._drift.check`):

```js
if (result.state === 'not_ready') {
  if (SpecPreflight.#isExemptGeneration(result, issue)) {
    return { verdict: 'ok', summary: '', result, plan: null };
  }

  return { verdict: 'not_ready', summary: SpecPreflight.#notReady(result, invalidDetail), result, plan: null };
}
```

`#format` already produces the right output shape for this: it only prints `HUB`/`PART` lines when `result.state === 'ready'` (`const hub = result.state === 'ready' ? result.hub : ''; const parts = result.state === 'ready' ? result.parts : [];`), so a `not_ready` result reaching `#format` via the `ok`-with-empty-summary path already renders `PREFLIGHT=ok\nSUMMARY=\nHUB=\n` with no code change needed there — verify this holds once the test in step 02 is written, and adjust `#format` only if it does not.

Do **not** route this through `#verdict`/`#changed`: those assume `result.state` is `'none'` or `'ready'`, and a `not_ready` result passed through them would be meaningless (`result.state === 'none'` check would be `false`, `plan.hub !== result.hub` would compare against a `result.hub` that is legitimately the issue's own declared (not-yet-existing) hub, producing a bogus `changed` verdict). The direct `{ verdict: 'ok', summary: '', result, plan: null }` return above is deliberately a third, narrower path, not a detour through the existing `'none'`/`'ready'` logic.

## Files to Change

- `core/lib/commands/shared/SpecPreflight.js` — add the `GENERATION_LABEL` constant, the `#isExemptGeneration` helper, and the new branch in `#inspect` described above.
