# Plan: Resume a merged release PR with a missing tag

Issue: [1045-resume-a-merged-release-pr-with-a-missing-tag.md](../../issues/1045-resume-a-merged-release-pr-with-a-missing-tag.md)

## Overview
`scripts/release.sh V` learns to finish a release whose PR was merged but never tagged: it waits for CI on the merge commit, asks for confirmation and tags it.

See [infra.md](infra.md) for the full plan.
