# Infra Plan: Run the standalone test_*.sh shell tests in CI

Main plan: [plan.md](plan.md)

## Shared contracts

You produce the **runner interface** and the **make target** exactly as written in [plan.md](plan.md#shared-contracts), and you enforce the **test contract** there. The scripter's fixes to `test_run_update_install_cli.sh` and `test_origin_resolution.sh` must pass under your runner; the CI job will only go green once both land.

## Steps

- [01 — Write the runner and its self-test](infra/01-runner-and-self-test.md)
- [02 — Add the make target and the CircleCI job](infra/02-make-target-and-ci-job.md)
- [03 — Fix the publish test and update docs](infra/03-publish-test-and-docs.md)

## CI Checks

- repo root: `make shell-test` (CI job: `shell-tests`), run inside the image with `docker run --rm --platform linux/amd64 -v "$PWD":/home/circleci/project -w /home/circleci/project --entrypoint bash darthjee/circleci_node:0.2.1 -c 'git config --global --add safe.directory "*"; make shell-test'` on a clone whose origin is `https://github.com/darthjee/arcanum.git`.
- `.circleci/config.yml`: validate with `circleci config validate` if the CLI is available.

## Notes

- `make` exists in the CI image; `timeout` does not (nor on macOS), so the time limit must be pure bash.
- Under amd64 emulation the full suite takes about 100 s; natively about 45 s.
