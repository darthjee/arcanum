# Plan: Refactor: separate the IssueClient factory role from GithubIssueService

Issue: [1128-refactor-separate-the-issueclient-factory-role-from-githubissueservice.md](../../issues/1128-refactor-separate-the-issueclient-factory-role-from-githubissueservice.md)

## Overview
Split `GithubIssueService` into an `IssueClient` factory and stateless helpers under `core/lib/utils/`, leaving the service with issue creation only. Pure refactor.

See [node.md](node.md) for the full plan.
