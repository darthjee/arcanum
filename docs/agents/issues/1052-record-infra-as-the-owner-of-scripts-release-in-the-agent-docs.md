# Record infra as the owner of scripts/release* in the agent docs

## Context

This is a follow-up from epic #1039, which decided that the owner of `scripts/release*` is `infra`. That decision was never recorded: none of `.claude/agents/infra.md`, the agent table in `AGENTS.md`, or the agent table in `.claude/agents/architect.md` mentions `scripts/release.sh`, `scripts/release/`, or their tests. Without it, work on the release script has no documented specialist to be delegated to.

## What needs to be done

Add ownership of the following to `infra`:

- `scripts/release.sh`
- `scripts/release/`
- the tests: `scripts/test_release_*.sh` and `scripts/release_test_fixture.sh`

Record it in these three files:

- `.claude/agents/infra.md`: the "Your scope" section (and the frontmatter `description`, so that release script tasks are routed to `infra`).
- `AGENTS.md`: the `infra` row of the agent table.
- `.claude/agents/architect.md`: the `infra` row of the specialist agents table.

## Acceptance criteria

- [ ] `.claude/agents/infra.md` states that `infra` owns `scripts/release.sh`, `scripts/release/`, `scripts/test_release_*.sh` and `scripts/release_test_fixture.sh`.
- [ ] The `infra` row in `AGENTS.md` states the same ownership.
- [ ] The `infra` row in `.claude/agents/architect.md` states the same ownership.
