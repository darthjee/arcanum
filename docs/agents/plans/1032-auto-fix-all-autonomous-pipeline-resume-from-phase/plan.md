# Plan: Auto-fix-all autonomous pipeline: resume from phase

Issue: [1032-auto-fix-all-autonomous-pipeline-resume-from-phase.md](../../issues/1032-auto-fix-all-autonomous-pipeline-resume-from-phase.md)

## Overview
A native-only command asks the Issue entity (#1056) for an issue's phase and prints the step to start at. `auto-fix-all` uses it to skip the stages already done, and resumes answered blocking questions when enhance and discuss are skipped.
Spec: [Auto-fix-all autonomous pipeline](docs/agents/specs/auto-fix-all-autonomous-pipeline/specs.md)
Spec revision: `sha256:3e6d64393894eb32a3556317d77266562ad242378643c34dd0406b878347e0b2`
The spec wins on technical detail; the issue on scope.

## Agents involved

- [node](node.md)
- [scripter](scripter.md)
- [skill-writer](skill-writer.md)
- [architect](architect.md)

## Shared contracts

- **Command:** `auto-fix-all-resume-step <repo_path> <id>`, native-only.
- **Shim:** `auto-fix-all/scripts/resume_step.sh <repo_path> <id>`.
- **Output:** one stdout line, `START=<enhance|discuss|plan|implement|monitor>`, exit 0.
- **Fallback:** if the phase query fails or returns an unknown value, a warning goes to stderr, stdout is `START=enhance`, exit 0. A usage error exits 1.
- **Phase source:** the Issue entity from #1056. The command never reads labels itself.

## Prerequisite

Do not implement until #1056 is closed. Its interface does not exist yet, so the node step must use what it actually ships, and this plan should be revisited if that interface cannot express the five phases.
