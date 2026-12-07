# Fix the publish test and update docs

**`scripts/test_publish_cli_package.sh`:** today it stubs `npm`, `yarn` and `sleep` but not `circleci`. So the result depends on the host: with no `circleci`, `publish_cli_package.sh` exits early ("No circleci CLI to mint the OIDC token") and the happy-path cases fail; with a real `circleci` (a dev machine or a CircleCI job), it calls the real `circleci run oidc get`. Add a `circleci` stub to `BIN_DIR` that logs its arguments to `CALL_LOG` and, for `run oidc get ...`, prints a fake token (e.g. `fake-id-token`). Then:

- Assert the happy path logs a `circleci run oidc get` call with the `npm:registry.npmjs.org` audience.
- Add a case that hides `circleci` from `PATH` (a `BIN_DIR` without the stub and a `PATH` without any real `circleci`, e.g. a minimal `PATH` built from `BIN_DIR` plus the directories of `node`, `bash` and the coreutils the script needs). It asserts exit 1 and the "No circleci CLI" message on a real publish. Update the header's numbered case list.
- Remove "not wired into CI" from the header and say instead that it runs in CI through `scripts/run_shell_tests.sh` (`shell-tests` job).

**`scripts/test_bump_version.sh`:** same header wording change; no behaviour change.

**`AGENTS.md`**, `## Conventions`: add one bullet saying that standalone shell tests are named `test_*.sh` and must follow the test contract: run as `bash <path>` from the repo root with stdin closed; exit 0 for pass, 77 (after `SKIP: <reason>`) for skip, anything else for fail. Also: stub every external CLI they reach, and add no registration step, since `scripts/run_shell_tests.sh` discovers them automatically and the `shell-tests` CircleCI job runs them. Link `scripts/run_shell_tests.sh`.

**`AGENTS.md`** and **`docs/agents/architecture/agent-roster-and-delegation.md`**: extend `infra`'s scope cell to mention the `shell-tests` job and `scripts/run_shell_tests.sh`. Update `.claude/agents/infra.md` to match.

## Files to Change

- `scripts/test_publish_cli_package.sh` — `circleci` stub, new no-`circleci` case, header.
- `scripts/test_bump_version.sh` — header wording.
- `AGENTS.md` — conventions bullet and infra scope.
- `docs/agents/architecture/agent-roster-and-delegation.md` — infra scope.
- `.claude/agents/infra.md` — infra scope.
