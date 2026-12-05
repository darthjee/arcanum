# Specs
Jasmine specs following the existing spec-hub specs. Use `createSpecRepo` / `gitFixtureRepo` for a repo with an `origin/main`-style base ref, and a fake `IssueClient` (or `fakeGhBin` / `fakeFetch`) serving open issues. Each refusal also asserts the exact `FAIL=` line.

- `SpecFoldMap_spec.js`: label forms (part, part-sections, hub, invalid); gaps for an unmapped part, hub section and section-mapped part section; `drop` rows count as mapped; fenced headings ignored; destination parsing (multiple paths joined by `and`, notes, fragments) and each refused path (outside `docs/agents/`, absolute, `..`, under `docs/agents/specs/`); a not-yet-existing destination passes.
- `SpecFoldPreflight_spec.js`: one example per refusal row. Open pointer, with the fold-issue, `Epic` and pull-request exclusions. Unmapped entries. Unlisted file, symlink, and a listed part absent at the base ref. Each destination refusal. `Drafting` and `Ready` refused, `Implementing` passing. `Folded by` missing or different. Several failures reported together. A clean directory hub and a clean single-file hub pass. A working tree where the spec files are already deleted still passes, because the base ref is read.
- `SpecFoldVerify_spec.js`: a leftover file, directory and symlink; a leftover index row; no footer; only a footer with a different `#N`; a pass; an index row that is already gone.
- `SpecFoldCheck_spec.js`: usage errors (no args, bad hub path, non-numeric issue, unknown flag) throw without `STATUS=`; pass output; refusal throws a `DispatchFailure` with exit `1` and the `STATUS=fail` stdout; a failed issue listing is an operational error.
- `IssueClient_spec.js`: `listOpenIssues` paginates across several pages, drops pull requests and maps the fields; a failure throws the documented message.
- Read-only assertion: no `POST`/`PATCH`/`PUT`/`DELETE` request (or `gh issue edit` call) in any mode (acceptance criterion 7, "closed issues untouched").
- `SpecResolver` / `SpecHubMetadata` specs stay green after `partTargets` moves; add a direct spec for the public `partTargets`.

## Files to Change
- `core/spec/lib/utils/spec-hub/SpecFoldMap_spec.js` — new.
- `core/spec/lib/utils/spec-hub/SpecFoldPreflight_spec.js` — new.
- `core/spec/lib/utils/spec-hub/SpecFoldVerify_spec.js` — new.
- `core/spec/lib/commands/shared/SpecFoldCheck_spec.js` — new.
- `core/spec/lib/utils/github/IssueClient_spec.js` — `listOpenIssues`.
- `core/spec/lib/utils/spec-hub/SpecHubMetadata_spec.js` — `partTargets`.
