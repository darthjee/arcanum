# Generate Sub-Issue Files and Confirm

By this point, [discuss.md](discuss.md) has already pushed the updated parent draft to GitHub, and the discussion determined how the issue splits into sub-issues.

## 1. Generate one local file per sub-issue

First read the decided flow (it was recorded by [discuss.md](discuss.md#2-decide-the-spec-flow-and-the-hub-path)):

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

### Check the shape of the set

Before step 2, run:

```bash
../scripts/spec_flow_draft.sh "$REPO_PATH" <id> check
```

> Prints `STATUS=ok` (exit 0, always so for Flow C), or `STATUS=invalid` plus one `REASON=<text>` (exit 2).

- **`STATUS=invalid`:** show the `REASON=` line and go back to the dialogue or the drafts until the check passes. A Flow B set with no implementation issue is refused here: suggest switching to Flow A (`../scripts/spec_flow_prompt.sh "$REPO_PATH" --issue <id> --set specs-first`, then re-agree the hub path as in [discuss.md](discuss.md#24-hub-path-flow-a-or-flow-b-only)).
- **Exit 1:** **fail with** `Spec flow check` (see [push.md](push.md#failed-exits)).

## 2. Summarize and confirm

Once every sub-issue file has been generated, show the user a summary: the count of sub-issues and each one's title. In Flow A and Flow B, show each sub-issue's type beside its title, and the hub path once. Ask for explicit confirmation, e.g.:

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
- **Exits 1 (declined)** — stop here. Tell the user the sub-issue files, and in Flow A and Flow B the recorded flow, hub path and draft types (`docs/agents/issues/<id>.split.json`), remain locally under `docs/agents/issues/` (not committed, not pushed to GitHub) and nothing else was changed; they can resume later by re-running this skill — [fetch.md](fetch.md)'s existing-sub-issues check won't trigger yet (nothing was pushed), and any already-generated files are picked up as the starting count the next time a file is created. The recorded flow is found again by the resume check in [discuss.md](discuss.md#21-resume-check). Then release the working tree and print the `declined` report (relayed verbatim, see [push.md](push.md#closing-report)), and end — no next-step offer:

  ```bash
  ../../arcanum/_lib/checkout_safe_branch.sh "$REPO_PATH"
  ../../arcanum/_lib/finish_report.sh "$REPO_PATH" --skill arcanum-split-issue --status declined --issue <id> \
    --summary "Split of issue #<id> declined; sub-issue files kept locally." [--label-change <planning change>]
  ```

  > Resolve both scripts relative to this file's directory. Pass `--label-change <planning change>` only if [fetch.md](fetch.md) derived one; no sub-issue was created, so pass no `--sub-issue`.
