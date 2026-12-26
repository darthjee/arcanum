# Plan: Issue phase query: add the findOpenPr lookup

Issue: [1064-issue-phase-query-add-the-findopenpr-lookup.md](../../issues/1064-issue-phase-query-add-the-findopenpr-lookup.md)

## Overview
Add `findOpenPr(branch)` to the GitHub pull request client and its facade: it returns the open same-repository PR of a branch or `null`, and rejects when the lookup fails.

Spec: [Spec: Issue phase query](docs/agents/specs/issue-phase-query/specs.md)
Spec revision: `sha256:00c0c7c42968d8062af6245708dec0485db78762e8144c90e01f64f8dfafa3dd`
The spec wins on technical detail; the issue on scope.

See [node.md](node.md) for the full plan.
