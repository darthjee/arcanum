# Issue: Record infra as the owner of scripts/release* in the agent docs

## Description
Follow-up from epic #1039, which decided that `infra` owns `scripts/release*`. Record that ownership in the agent docs.

## Problem
None of `.claude/agents/infra.md`, the agent table in `AGENTS.md`, or the agent table in `.claude/agents/architect.md` mentions `scripts/release.sh`, `scripts/release/`, or their tests. Work on the release script has no documented specialist to be delegated to.

## Expected Behavior
- [ ] `.claude/agents/infra.md` states that `infra` owns `scripts/release.sh`, `scripts/release/`, `scripts/test_release_*.sh` and `scripts/release_test_fixture.sh`.
- [ ] The `infra` row in `AGENTS.md` states the same ownership.
- [ ] The `infra` row in `.claude/agents/architect.md` states the same ownership.

## Solution
- `.claude/agents/infra.md`: add the ownership to the "Your scope" section, and to the frontmatter `description` so that release script tasks are routed to `infra`.
- `AGENTS.md`: extend the `infra` row of the agent table.
- `.claude/agents/architect.md`: extend the `infra` row of the specialist agents table.
