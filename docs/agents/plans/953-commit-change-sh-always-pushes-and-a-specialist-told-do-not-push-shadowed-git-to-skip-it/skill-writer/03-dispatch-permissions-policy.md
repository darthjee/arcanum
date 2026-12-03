# dispatch-permissions.md policy
Record the rule as policy in `docs/agents/architecture/dispatch-permissions.md` (delegated by the architect for this issue; see the Notes in `../skill-writer.md`).

- Add a new section, e.g. `## Never alter a pipeline script's behaviour`, after "Decision and resulting patterns" or inside "Policy for future specialists/dispatch paths". It explains:
  - Allowlisted scripts such as `commit_change.sh` are trusted because their behaviour is fixed and reviewed. Shadowing `git` on `PATH`, wrapping or patching the script, or overriding env vars or git config to change what the script does silently voids that trust. This is the incident #953 records.
  - The rule: no agent shadows, wraps or patches `git` or any pipeline script. A conflict between instructions and script behaviour is reported back to the architect. The architect never issues instructions a script cannot satisfy (e.g. "do not push" alongside `commit_change.sh`).
  - The written rule plus escalation is the control. Technical hardening (absolute `git` path, sanitised `PATH`) is deliberately out of scope for now.
- In the Audit table row for `commit_change.sh`, add that the push is unconditional (there is no commit-only mode), and link to the new section.

## Files to Change
- `docs/agents/architecture/dispatch-permissions.md` — the new policy section and the clarified `commit_change.sh` table row.
