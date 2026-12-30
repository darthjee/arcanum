# Plan: Start the spec hub for the shared global config

Issue: [1115-start-the-spec-hub-for-the-shared-global-config.md](../issues/1115-start-the-spec-hub-for-the-shared-global-config.md)

## Overview

Create the initial pipeline spec hub and outline parts for the harness-neutral shared global configuration feature. The result will make issue #1110 ready to plan while leaving the detailed specification, implementation, and planning exemption out of scope.

## Context

Issue #1109 defines the shared `~/.arcanum/config.json` fallback and explicitly splits the spec work into resolution, writes, CLI, and runtime parts. Issue #1110 is the generation issue, but it is blocked because the hub named for this spec does not exist yet. Issue #1115 creates only the minimal drafting scaffold required to unblock that flow.

## Steps

- [01 — Create the spec hub](plan/01-create-spec-hub.md)
- [02 — Create the part outlines](plan/02-create-part-outlines.md)
- [03 — Register and validate the hub](plan/03-register-and-validate.md)

## Notes

- Do not implement or detail the specification beyond short outlines.
- Do not change the planning-step spec exemption; that is explicitly out of scope.
