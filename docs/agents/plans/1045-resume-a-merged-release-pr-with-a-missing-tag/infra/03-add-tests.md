# Test the merged resume

Extend the fixture: the `gh pr list` stub answers `--state merged` from a separate `STUB_MERGED_PR_LIST` (default `[]`), and a helper builds a merged release on the bare origin (release commit, squash commit on `main`, `refs/pull/99/head`).

Cases:
- resumes and tags the merge commit, with no new PR, commit or merge;
- `main` past the merge commit: tags the merge commit and prints how far ahead it is;
- release branch deleted on origin: still resumes;
- an open release PR at the same time: the merged one is handled;
- declined confirmation and red CI: nothing is tagged;
- each refusal of step 01 leaves the repository unchanged, including `main` moved during the merge, a tag on another commit, a higher tag and several matches;
- a cross-repository or wrong-branch PR is ignored.

Update any existing assertion on the old "cannot resume" texts.

## Files to Change
- `scripts/release_test_fixture.sh` — merged list stub and helper.
- `scripts/test_release_resume_merged.sh` — new, picked up by `run_shell_tests.sh`.
- `scripts/test_release_*.sh` — only where messages changed.
