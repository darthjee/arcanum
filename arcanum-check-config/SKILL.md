---
name: arcanum-check-config
description: Shows what each arcanum config tier (local state → repo config → global config) holds for a key, plus the final resolved value and which tier it came from. Read-only. Usage: /arcanum-check-config <namespace.key[.sub...]> (e.g. /arcanum-check-config git.authors)
requires:
  - skill.discovery
  - skill.invocation
  - skill.metadata
  - shell.execute
  - config.resolve
---

Show where an arcanum config value comes from — no user interaction.

The `global` tier spans two files, tried in order: the harness file (`arcanum-config.json` in `CLAUDE_CONFIG_DIR`, else `~/.claude`), then the shared file `~/.arcanum/config.json`. In the output, `global.sources.harness` and `global.sources.shared` report what each one holds, while `global.file` and `global.value` show the effective one.

## Step 1 — Resolve REPO_PATH

Resolve `REPO_PATH="$(pwd)"` now — the one moment the target project's root can be trusted from ambient cwd.

## Step 2 — Query the config chain

Run, with `<key>` being the skill's argument (pass an empty string if no argument was given — the script prints the usage error):

```bash
scripts/check_config.sh "$REPO_PATH" "<key>"
```

## Step 3 — Report

- **Exit `0`:** relay stdout verbatim in a fenced `json` block, then add one sentence: "The final value comes from the `<final.source>` tier." — or, when `final.origin` is present, "The final value comes from the `global` tier, from the <final.origin> file (`<global.file>`)." — or, when `final.source` is `null`, "No tier sets `<key>`."
  - Then, for each tier whose object has `"ignored": "tier not allowed"`, add one sentence: "`<tier>` sets `<key>`, but arcanum does not read it from that tier (see `shared/lib/config/keys.json`)." That key's `tiers` field in `keys.json` lists the tiers arcanum reads it from, and `final` never comes from an ignored tier.
- **Non-zero exit:** relay stderr as-is and stop.
