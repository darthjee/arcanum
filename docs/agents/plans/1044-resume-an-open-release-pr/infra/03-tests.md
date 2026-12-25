# Tests
Add `scripts/test_release_resume.sh` using `release_test_fixture.sh`, with a helper that pushes `release/1.2.4` with a bump commit and sets `STUB_PR_LIST`.

Cases: successful resume through the tag (also without the local branch, and with an explicit version), with no `pr create` and no new commit; fork PR ignored; non-strict branch name ignored; other version; two release PRs; wrong base; extra commit; `main` moved; wrong subject; wrong `arcanum.version`; head differs from the origin branch; `--dry-run`; failed `pr list`; red CI (`3`) followed by a green rerun that resumes. Refusals leave `snapshot` unchanged.

Update existing assertions on the old "already open" and "cannot resume" messages, and add the new fields to their stubbed PR lists.

## Files to Change
- `scripts/test_release_resume.sh` — new.
- `scripts/release_test_fixture.sh` — resume helper, if shared.
- `scripts/test_release_*.sh` — updated assertions.
