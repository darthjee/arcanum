# Add the plan-recovery command

Implement contract 1 as `core/lib/commands/shared/PlanRecovery.js`, registered as `plan-recovery` in `core/lib/core/commands.js`. Add it to the header comment's command list there, and to the name lists and the module/method map in `core/spec/lib/core/commands_spec.js`.

Behavior:

1. Validate arguments: a numeric `issue_id`, a non-empty `plan_dir` not starting with `-`, and at most one of `--diff`, `--restamp`, `--replan`. On a usage error, exit `1`.
2. Run `SpecPreflight` in-process (injected, as `SpecPreflight` injects `SpecDrift`). Not stale: return `STALE=false`. For an action flag in that case, `--diff` prints nothing, and `--restamp` / `--replan` are rejected with exit `2`.
3. Work out `KIND` from the preflight inputs: `revision` for same hub with drift `changed` (row 6c), otherwise `hub`. Expose what is needed from `SpecPreflight` (e.g. a public method returning the verdict and the `SpecDrift.check` result) rather than parsing its summary text. Only the prefix is a contract.
4. Diff: the baseline is `git log -1 --format=%H -- <plan_dir>`. The files are the current hub plus parts (from the resolver), plus the plan's hub when it differs and still exists. Run `git diff <baseline> -- <files>`. With no baseline, give the `no baseline` line.
5. Menu (no flag, stale): with a TTY, print the summary and the sanitized diff, then the options in order `replan`, `restamp` (only `KIND=revision`), `keep`, `chat`, and carry out the choice. With no TTY, exit `4` with `FALLBACK=chat`, `MESSAGE=` and `OPTION=` lines. Put the pure menu logic (labels, option list, sanitizing) in a small helper next to `SpecDialogueMenu`, e.g. `core/lib/utils/spec-hub/PlanRecoveryMenu.js`, reusing its sanitizing rather than copying it.
6. `restamp`: compute the current revision the same way `SpecDrift`'s stamp mode does (reuse it; do not hash by hand). Rewrite every column-0 `Spec revision:` line in the top-level `*.md` files of `<plan_dir>`, and output `RESTAMPED=` per file and `REVISION=`. Then re-check with `SpecDrift.check` and fail (exit `1`) if the drift is not `none`.
7. `replan`: remove the directory's contents, keep the empty directory, and output `REMOVED=<plan_dir>`.

Specs: `core/spec/lib/commands/shared/PlanRecovery_spec.js` covers:

- not stale;
- each stale row mapped to `KIND` and the offered options;
- the restamp rewrite touching only the stamp line(s), with the drift `none` afterwards;
- restamp rejected for `KIND=hub`;
- replan emptying the directory;
- the diff with and without a baseline;
- TTY choice handling via `ARCANUM_TTY_DEVICE`;
- the no-TTY fallback lines;
- usage errors.

Add a spec for the menu helper, and `core/spec/bin/planRecoveryEngineDispatch_spec.js` modeled on `specDialogueEngineDispatch_spec.js`.

## Files to Change
- `core/lib/commands/shared/PlanRecovery.js` — new command.
- `core/lib/utils/spec-hub/PlanRecoveryMenu.js` — new pure menu helper.
- `core/lib/commands/shared/SpecPreflight.js` — expose the verdict inputs publicly for reuse (no behavior change).
- `core/lib/core/commands.js` — register `plan-recovery`.
- `core/spec/lib/core/commands_spec.js` — expect the new command.
- `core/spec/lib/commands/shared/PlanRecovery_spec.js` — new.
- `core/spec/lib/utils/spec-hub/PlanRecoveryMenu_spec.js` — new.
- `core/spec/bin/planRecoveryEngineDispatch_spec.js` — new, through scripter's shim.
