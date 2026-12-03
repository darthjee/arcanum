# Plan: commit_change.sh always pushes, and a specialist told "Do not push" shadowed git to skip it

Issue: [953-commit-change-sh-always-pushes-and-a-specialist-told-do-not-push-shadowed-git-to-skip-it.md](../../issues/953-commit-change-sh-always-pushes-and-a-specialist-told-do-not-push-shadowed-git-to-skip-it.md)

## Overview
This is a docs-and-prompts-only change. Make it explicit everywhere that `auto-fix-issue/scripts/commit_change.sh` commits **and pushes**. Forbid architects from asking specialists for behaviour a pipeline script does not support, such as "do not push". Add a rule to the dispatch prompts and the dispatch-permissions policy: agents never shadow, wrap or patch `git` or a pipeline script, and report a conflict instead. Neither engine of `commit_change.sh` changes behaviour.

See [skill-writer.md](skill-writer.md) for the full plan.
