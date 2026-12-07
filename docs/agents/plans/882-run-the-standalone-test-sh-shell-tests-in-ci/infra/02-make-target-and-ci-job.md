# Add the make target and the CircleCI job

**Makefile:** add a `shell-test` target that runs `scripts/run_shell_tests.sh` on the host. Add it to `.PHONY` if the Makefile declares one. Add a short paragraph to the Makefile's header comment, in the same style as the `mod-check` note: it runs every standalone `test_*.sh`, on the host, and `SHELL_TEST_TIMEOUT` overrides the per-test limit.

**`.circleci/config.yml`:**

- Add a `shell-tests` job: `docker: - image: darthjee/circleci_node:0.2.1`, `working_directory: ~/project`, steps `checkout` (path `~/project`, like `mod-checks`) then a `run` named `Run the standalone shell tests` with `command: make shell-test`. No `context`, no env vars, no secrets.
- Add `- shell-tests:` to the `test` workflow with the same `filters: tags: ignore: /.*/` block as its siblings.
- Add a comment paragraph to the file's top-of-file job notes describing the `shell-tests` job (what it runs, why it is separate, and that it attaches no context so no publish credentials reach the tests).

## Files to Change

- `Makefile` — `shell-test` target and header note.
- `.circleci/config.yml` — `shell-tests` job, workflow entry, header comment.
