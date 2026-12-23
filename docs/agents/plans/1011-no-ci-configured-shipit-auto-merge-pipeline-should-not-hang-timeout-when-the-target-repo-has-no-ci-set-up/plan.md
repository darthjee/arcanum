# Plan: No CI configured: shipit auto-merge pipeline should not hang/timeout when the target repo has no CI set up

Issue: [1011-no-ci-configured-shipit-auto-merge-pipeline-should-not-hang-timeout-when-the-target-repo-has-no-ci-set-up.md](../issues/1011-no-ci-configured-shipit-auto-merge-pipeline-should-not-hang-timeout-when-the-target-repo-has-no-ci-set-up.md)

## Overview

Add an explicit, human-asserted config key, `auto-fix-all.ci_configured` (boolean, default `true`/absent), so a `shipit`-labeled PR on a CI-less repo can resolve immediately as `passed` instead of waiting out the hour-long `ci_timeout_minutes` cap. The fix lands in both the shell (`wait_ci_shell.sh`) and native (`PrChecker.js`) CI-wait engines to preserve their parity contract. No auto-detection: zero check-runs forever is indistinguishable from CI that is configured but silently broken, so "no CI" must be declared, not inferred. The unconfigured default path keeps today's timing, but the `ci-stuck`/`timeout` message is corrected for the `CHECKS=""` case, which already means (and will continue to mean) "no check-run was ever registered."

## Agents involved

- [shared](shared.md)
- [node](node.md)
- [scripter](scripter.md)
- [skill-writer](skill-writer.md)

## Shared contracts

1. **Config key `auto-fix-all.ci_configured`** (boolean, 3-tier `config_chain_read` chain, default `true`/absent — same shape as `ignored_check_patterns`/`ci_timeout_minutes`). Produced by `shared` (`shared/lib/config/keys.json` registration + `RepoConfig.js#getCiConfigured()`). Consumed by:
   - `scripter`'s `wait_ci_shell.sh`, which reads the chain directly via `config_chain_read . auto-fix-all ci_configured` (same convention as `ignored_check_patterns`).
   - `node`'s `AutoFixAllWaitCi.js`, which reads it via `RepoConfig.js#getCiConfigured()` and passes it into `PrChecker#pollOnce`'s new `ciConfigured` option.
2. **Output contract**: when `ci_configured` is `false` and the head commit's non-ignored check-runs are empty on the very first poll, both `wait_ci_shell.sh` (scripter) and `PrChecker.js` (node) must print exactly `passed\n` and exit `0` — byte-identical, per the existing shell/native parity contract (`docs/agents/architecture/script-engine.md`). `wait_ci_and_merge_shell.sh` / `AutoFixAllWaitCiAndMerge.js` need no change: both already merge on `passed`.
3. **Messaging contract**: `CHECKS=""` in the existing `OUTCOME=ci-stuck`/`timeout` output already means, and continues to mean, "no check-run was ever registered" — distinct from named check-runs that started and got stuck, which always populate `CHECKS`. `skill-writer`'s message-text branch relies on this existing, unchanged distinction; neither `scripter` nor `node` needs to introduce any new output value for it.

## Notes

- The architect updates the two cross-cutting docs directly, since neither belongs to a single involved agent's folder: `docs/agents/architecture/config-keys.md` ("The CI wait contract" table and the `auto-fix-all.*` key rows) and `docs/guides/arcanum-repo-config.md` (new `ci_configured` key paragraph, alongside the existing `ci_timeout_minutes`/`ignored_check_patterns` ones).
- No migration, no new root-level folder, no script-driven/TTY interaction, no performance or security impact — the new key is optional and defaults to today's behavior.
