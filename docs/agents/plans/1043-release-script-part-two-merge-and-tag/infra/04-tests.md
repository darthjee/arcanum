# Tests

- `release_test_fixture.sh`: `run_release` feeds stdin from a variable, empty by default, so a test run by hand never blocks on the terminal. The `gh` stub gains:
  - `pr merge`: squash-merges the release branch into the bare origin's `main`, records the merge SHA, and can be told to fail before or after merging;
  - `pr view` asking for `mergeCommit`: answers from that state (apart from the scripted polling views);
  - `api graphql`: scripted answers like the PR views.
- Existing cases in `test_release_pr.sh` that expect exit `0` with "done by hand" or "is green" now run on to the merge: adjust their arguments, stubs and messages.
- New `test_release_merge.sh` and `test_release_tags.sh` (split further if a file passes about 200 lines):
  - confirmations: yes, no, end of input, `--yes`, at both prompts;
  - merge: head changed, checks red after the prompt, `main` moved, merge command failing with the PR open and with it merged;
  - main CI: red, pending then green, no checks, truncated list, failing query, timeout;
  - tag: already on the merge commit (annotated and lightweight), on another commit (local and remote), rejected push;
  - full green run: annotated tag on the merge commit in origin, nothing else pushed;
  - after-merge failures print the manual commands.

## Files to Change
- `scripts/release_test_fixture.sh` — stdin and stubs.
- `scripts/test_release_pr.sh` — updated expectations.
- `scripts/test_release_merge.sh` — new.
- `scripts/test_release_tags.sh` — new.
