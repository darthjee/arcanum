# Generate Sub-Issue Files and Confirm

By this point, [discuss.md](discuss.md) has already pushed the updated parent draft to GitHub, and the discussion determined how the issue splits into sub-issues.

## 1. Generate one local file per sub-issue

First read the split mode. It was detected (and recorded) by [discuss.md](discuss.md#1b-detect-the-split-mode); re-running the detection is idempotent, so a resumed run lands on the same mode:

```bash
../scripts/spec_split_mode.sh "$REPO_PATH" <id> detect
```

> Resolve `../scripts/spec_split_mode.sh` relative to this file's directory. Prints `MODE=normal|normal_pointer|spec_driven|anomaly` and `HUB=<path or empty>` (exit 0). On exit 1 (`STATUS=failed`, `ERROR=`), **fail with** `Spec split mode` (see [push.md](push.md#failed-exits)).

- `MODE=spec_driven`: follow [Spec-driven drafts](#spec-driven-drafts-modespec_driven).
- `MODE=normal_pointer`: follow [Pointer copy](#pointer-copy-modenormal_pointer).
- `MODE=anomaly`: the dialogue of [discuss.md](discuss.md#1b-detect-the-split-mode) was not completed. Go back to it.
- `MODE=normal`: read the decided flow (it was recorded by [discuss.md](discuss.md#2-decide-the-spec-flow-and-the-hub-path)):

  ```bash
  ../scripts/spec_flow_prompt.sh "$REPO_PATH" --issue <id> --recorded
  ```

  > Resolve `../scripts/spec_flow_prompt.sh` relative to this file's directory. Prints `FLOW=<flow or empty>` and `HUB=<path or empty>` (exit 0).

  - `FLOW=specs-first` (Flow A) or `FLOW=specs-inline` (Flow B): follow [Flow A and Flow B drafts](#flow-a-and-flow-b-drafts).
  - Any other value, including empty (Flow C): follow [Flow C drafts](#flow-c-drafts), which is today's behaviour unchanged.

### Flow C drafts

For each agreed sub-issue, write its body to a temporary file, then run:

```bash
../scripts/create_sub_issue_file.sh "$REPO_PATH" <id> "<sub-issue title>" <body_file>
```

> Resolve `../scripts/create_sub_issue_file.sh` relative to this file's directory. Prints `FILE=<path written>` — the script determines the next zero-padded count on its own by scanning existing `docs/agents/issues/<id>_*` files, so call it once per sub-issue, in whatever order you want them numbered.

No templates and no `type` calls in Flow C.

### Flow A and Flow B drafts

Generate the sub-issues **in dependency order**, so the count order matches the dependency order: generation, then the enhancements, then the implementation-split (Flow A) or the implementations (Flow B), then the fold.

For each sub-issue:

1. Write its body to a temporary file from the matching template under `../templates/`, named after its type: `generation`, `enhancement`, `implementation_split` (Flow A only), `implementation` (Flow B only) or `fold`. For example `../templates/implementation_split.tmpl.md`.
   - Resolve `../templates/` relative to this file's directory.
   - Fill every `%%PLACEHOLDER%%` from the discussion, leave none behind, and remove the leading `<!-- Template note ... -->` comment.
   - Never write a `**Spec hub:**` line yourself: the next step stamps it.
2. Create the draft:

   ```bash
   ../scripts/create_sub_issue_file.sh "$REPO_PATH" <id> "<sub-issue title>" <body_file>
   ```

   > Prints `FILE=<path written>`, as in Flow C.

3. Record its type and stamp the pointer:

   ```bash
   ../scripts/spec_flow_draft.sh "$REPO_PATH" <id> type <FILE> <type>
   ```

   > Resolve `../scripts/spec_flow_draft.sh` relative to this file's directory. Records the type in the manifest and makes sure the `**Spec hub:**` pointer is on the first non-blank line after the draft's H1. Prints `TYPE=<type>` (exit 0). On exit 1 no Flow A or Flow B (or no hub) is recorded: **fail with** `Spec flow draft` (see [push.md](push.md#failed-exits)). On exit 2 it prints `ERROR=<reason>`: report it and fix the draft or its type before going on.

### Pointer copy (`MODE=normal_pointer`)

The parent carries a spec pointer, so the split is Flow C and every sub-issue copies that pointer. Generate the drafts exactly as in [Flow C drafts](#flow-c-drafts): no templates and no `type` calls. Then, for **each** draft, stamp the parent's pointer on it:

```bash
../scripts/spec_flow_draft.sh "$REPO_PATH" <id> stamp <FILE>
```

> Resolve `../scripts/spec_flow_draft.sh` relative to this file's directory. Puts the recorded `**Spec hub:**` pointer line, verbatim, on the first non-blank line after the draft's H1, and records no type. Prints `STAMPED=<file>` (exit 0). On exit 1 no pointer mode is recorded: **fail with** `Spec flow draft` (see [push.md](push.md#failed-exits)). On exit 2 it prints `ERROR=<reason>`: report it and fix the draft before going on.

Never write the `**Spec hub:**` line yourself. Then continue with [Check the shape of the set](#check-the-shape-of-the-set).

### Spec-driven drafts (`MODE=spec_driven`)

Generate the implementation issues **in dependency order**, so the count order matches the dependency order. For each sub-issue:

1. Write its body to a temporary file from `../templates/implementation.tmpl.md` (resolve `../templates/` relative to this file's directory).
   - Fill every `%%PLACEHOLDER%%` from the dialogue, leave none behind, and remove the leading `<!-- Template note ... -->` comment.
   - The H1 title must be exactly the title recorded for it by `spec_coverage.sh ... cover` in [spec_driven.md](spec_driven.md#3-dialogue).
   - Never write a `**Spec hub:**` line yourself: the next step stamps it.
2. Create the draft:

   ```bash
   ../scripts/create_sub_issue_file.sh "$REPO_PATH" <id> "<sub-issue title>" <body_file>
   ```

   > Prints `FILE=<path written>`, as in Flow C.

3. Record its type and stamp the pointer:

   ```bash
   ../scripts/spec_flow_draft.sh "$REPO_PATH" <id> type <FILE> implementation
   ```

   > Prints `TYPE=implementation` (exit 0). Any other type exits 2 with `ERROR=a spec-driven split creates implementation issues only; a new spec cycle needs a new epic`: relay it, and never retry with another type. On exit 1 no spec-driven mode is recorded: **fail with** `Spec flow draft` (see [push.md](push.md#failed-exits)).

Once **all** drafts exist, record each dependency edge the user confirmed in the dialogue (the blocked draft first, then the draft that blocks it):

```bash
../scripts/spec_flow_draft.sh "$REPO_PATH" <id> edge <blocked_draft> <blocker_draft>
```

> Prints `EDGE=<blocked>:<blocker>` (exit 0). An unknown draft, a self-edge or a cycle exits 2 with `ERROR=<reason>`: show it and agree a corrected order with the user. The link step in [push.md](push.md) creates the edges after the push. The edges toward the fold issue are not recorded here: they are derived from the hub at the link step.

Then continue with [Check the shape of the set](#check-the-shape-of-the-set).

### Check the shape of the set

Before step 2, run:

```bash
../scripts/spec_flow_draft.sh "$REPO_PATH" <id> check
```

> Prints `STATUS=ok` (exit 0, always so for Flow C and for `MODE=normal_pointer`), or `STATUS=invalid` plus one `REASON=<text>` (exit 2).

- **`STATUS=invalid`:** show the `REASON=` line and go back to the dialogue or the drafts until the check passes. A Flow B set with no implementation issue is refused here: suggest switching to Flow A (`../scripts/spec_flow_prompt.sh "$REPO_PATH" --issue <id> --set specs-first`, then re-agree the hub path as in [discuss.md](discuss.md#24-hub-path-flow-a-or-flow-b-only)).
- **Spec-driven `STATUS=invalid`:** the check refuses the set when it has no draft, when a draft is not of the `implementation` type, when a recorded coverage title matches no draft's H1 title, or when a unit is still neither covered nor waived (a gap). Show the `REASON=` line and go back to the dialogue ([spec_driven.md](spec_driven.md#3-dialogue)) or the drafts, then run the check again, until it passes. For a title mismatch, fix the draft's H1 or re-map the unit with `spec_coverage.sh ... uncover` and `cover`; never edit the manifest by hand.
- **Exit 1:** **fail with** `Spec flow check` (see [push.md](push.md#failed-exits)).

## 2. Summarize and confirm

Once every sub-issue file has been generated, show the user a summary: the count of sub-issues and each one's title. In Flow A and Flow B, show each sub-issue's type beside its title, and the hub path once. In a spec-driven split, the summary also shows:

- the hub path, once;
- the Coverage table: each fold-map unit with the title that covers it, or `waived: <reason>`;
- the dependency order between the implementation issues, as "<blocked> is blocked by <blocker>" lines;
- the fold issue the implementation issues will block, from the hub's `**Folded by:** #N`. If the hub has no usable `**Folded by:**`, say that no fold links will be created.

Ask for explicit confirmation, e.g.:

```text
About to create <N> GitHub issues, linked to #<id>:
- <title 1>
- <title 2>
...
Proceed? [y/n]
```

Check the reply deterministically:

```bash
../../discuss-issue/scripts/confirm.sh "<user's reply>"
```

> Resolve `../../discuss-issue/scripts/confirm.sh` relative to this file's directory — reused directly rather than duplicated.

- **Exits 0 (confirmed)** — proceed to [push.md](push.md).
- **Exits 1 (declined)** — stop here. Tell the user the sub-issue files, and in Flow A, Flow B and the spec-driven split the recorded flow or mode, hub path, draft types, coverage and edges (`docs/agents/issues/<id>.split.json`), remain locally under `docs/agents/issues/` (not committed, not pushed to GitHub) and nothing else was changed; they can resume later by re-running this skill — [fetch.md](fetch.md)'s existing-sub-issues check won't trigger yet (nothing was pushed), and any already-generated files are picked up as the starting count the next time a file is created. The recorded flow is found again by the resume check in [discuss.md](discuss.md#21-resume-check). Then release the working tree and print the `declined` report (relayed verbatim, see [push.md](push.md#closing-report)), and end — no next-step offer:

  ```bash
  ../../arcanum/_lib/checkout_safe_branch.sh "$REPO_PATH"
  ../../arcanum/_lib/finish_report.sh "$REPO_PATH" --skill arcanum-split-issue --status declined --issue <id> \
    --summary "Split of issue #<id> declined; sub-issue files kept locally." [--label-change <planning change>]
  ```

  > Resolve both scripts relative to this file's directory. Pass `--label-change <planning change>` only if [fetch.md](fetch.md) derived one; no sub-issue was created, so pass no `--sub-issue`.
