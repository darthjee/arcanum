// Single source of truth for the native CLI command registry — see
// docs/agents/architecture/script-engine.md. Both `core/bin/arcanum` and
// `core/lib/core/dispatcher.js` import `COMMANDS` from here so that adding
// a migrated entrypoint only ever means adding one entry to this table.

/**
 * @typedef {object} CommandEntry
 * @property {string} module - path to the implementing module, relative to
 *   `core/lib/` (e.g. `commands/shared/SpawnIssue.js`).
 * @property {string} method - method to invoke on the module's default export.
 * @property {'repo'|'claude'|'none'} [context] - how the dispatcher builds the
 *   module instance from the leading argument (absent ≡ `'none'`):
 *   - `'repo'` — `new ModuleClass(repoContext)` where `repoContext` is a
 *     `RepoContext` built from the leading `repoPath` argument; that leading
 *     argument is stripped from the method args. Set on
 *     `arcanum-check-config` (`validateRepoPath: false` — the config tiers
 *     are plain files, so the target need not be a git repo), on the
 *     native-only `arcanum-create-issue-start` / `-publish` pair, on the
 *     `arcanum-split-issue-*` and `auto-fix-all-*` lifecycle commands
 *     (checkout-from-main / cleanup-artifacts / reply-comment / wait-ci /
 *     wait-ci-and-merge, and the native-only, read-only resume-step), on `spawn-issue`, on `spec-resolve`, on the
 *     native-only `spec-drift`, `spec-fold-check` and `spec-preflight`, on `issue-blockers` (native-only), on the
 *     native-only `capability-check` (`validateRepoPath: false` — it reads
 *     only the arcanum install root), on the
 *     native-only, read-only `trusted-comments`, on
 *     `spec-dialogue` and `plan-recovery` (both host-only, native-only), on the native-only
 *     `arcanum-split-issue-spec-flow-prompt` (host-only) /
 *     `-spec-flow-draft` / `-spec-flow-link` trio and the native-only
 *     `arcanum-split-issue-spec-split-mode` / `-spec-coverage` pair, on
 *     `issue-body-push`, on the native-only `blocking-questions-*` trio
 *     (write / read / resume),
 *     on `auto-fix-issue-commit-change`,
 *     on the `auto-fix-all-github-*` family (add-tag / cleanup-branch /
 *     has-label / pr-merge / pr-number / pr-state / remove-tag), on
 *     the `auto-fix-issue-github-*` family (info / pr-create / pr-view /
 *     pr-ready), on the `github-issue-*` family (create / fetch / info /
 *     update / mark-created / mark-enhancing / mark-planning / mark-ready /
 *     mark-refined / mark-split), on `auto-monitor-issue-pr-resolve-pr-number`, on
 *     `auto-monitor-pr-monitor-pr`, on `auto-new-issue-commit-issue`, on
 *     `auto-plan-issue-commit-plan`, on `auto-plan-issue-auto-next`
 *     (host-only; `validateRepoPath: false` — its shell original only
 *     requires a directory, and a non-git one answers `REASON=branch`),
 *     on `discuss-issue-render-issue`, on
 *     `finish-report` (`validateRepoPath: false` — its shell original
 *     only reads `origin`, and only when an issue/PR URL is printed), on
 *     the `init-claude-*` family (set-ci-ignored-patterns /
 *     set-next-step-auto / set-next-step-clear (both native-only) /
 *     setup-docs-structure /
 *     setup-templates / stamp-arcanum-version /
 *     write-label-config-replace / write-label-config-remove /
 *     write-label-config-add / sync-labels — all
 *     `validateRepoPath: false`, since their shell originals never
 *     required the target project to be a git repo), and
 *     on the `auto-fix-all-queue-*` family (empty / list / next / pop /
 *     push / save / wait-next) — where
 *     `save` / `push` keep the Dispatcher `RepoContext#validate()` and the
 *     five file-only subcommands set `validateRepoPath: false` (their
 *     `repoPath` is only a queue-file path prefix).
 *   - `'claude'` — `new ModuleClass(claudeContext)` where `claudeContext` is a
 *     `ClaudeContext` built from the leading anchor argument; that leading
 *     argument is stripped from the method args. `permission-grant-add`
 *     and `arcanum-update-run-update-*`.
 *   - `'none'` / absent — `new ModuleClass()`, method args untouched. Applies
 *     to `dispatch-fixture-crash`, `auto-fix-all-config-*`,
 *     `auto-fix-issue-list-plan-agents`, `auto-fix-issue-list-plan-steps`,
 *     and `auto-fix-issue-run-checks`
 *     (their shims never thread a `repo_path` positional — see
 *     docs/agents/plans/431-migrate-auto-fix-issue-list-plan-agents-entrypoint-to-native-node-js/node.md,
 *     docs/agents/plans/432-migrate-auto-fix-issue-list-plan-steps-entrypoint-to-native-node-js/node.md,
 *     and
 *     docs/agents/plans/434-migrate-auto-fix-issue-run-checks-entrypoint-to-native-node-js/node.md),
 *     and to `next-step-prompt` (host-only; its shim forwards the raw
 *     `--repo <path> --command <cmd>...` flags, which the command parses
 *     and validates itself).
 * @property {boolean} [validateRepoPath] - defaults to `true` for
 *   `context: 'repo'`; set `false` to skip the Dispatcher-level
 *   `RepoContext#validate()` (e.g. entries with their own not-a-repo error
 *   contract). No effect for `context: 'claude'` / `'none'`.
 */

/**
 * Registry mapping each supported command name to the `core/lib/` module and
 * method that implements it. Keeping this table as the single source of truth
 * is what lets the router stay generic: adding a migrated entrypoint only ever
 * means adding one entry here.
 * @type {Object<string, CommandEntry>}
 */
export const COMMANDS = {
  'arcanum-check-config': {
    module: 'commands/arcanum-check-config/ArcanumCheckConfig.js',
    method: 'run',
    context: 'repo',
    validateRepoPath: false
  },
  'arcanum-create-issue-publish': {
    module: 'commands/arcanum-create-issue/ArcanumCreateIssuePublish.js',
    method: 'run',
    context: 'repo'
  },
  'arcanum-create-issue-start': {
    module: 'commands/arcanum-create-issue/ArcanumCreateIssueStart.js',
    method: 'run',
    context: 'repo'
  },
  'arcanum-split-issue-create-sub-issue': {
    module: 'commands/arcanum-split-issue/ArcanumSplitIssueCreateSubIssue.js',
    method: 'run',
    context: 'repo'
  },
  'arcanum-split-issue-create-sub-issue-file': {
    module: 'commands/arcanum-split-issue/ArcanumSplitIssueCreateSubIssueFile.js',
    method: 'run',
    context: 'repo'
  },
  'arcanum-split-issue-finish': {
    module: 'commands/arcanum-split-issue/ArcanumSplitIssueFinish.js',
    method: 'run',
    context: 'repo'
  },
  'arcanum-split-issue-push-sub-issues': {
    module: 'commands/arcanum-split-issue/ArcanumSplitIssuePushSubIssues.js',
    method: 'run',
    context: 'repo'
  },
  'arcanum-split-issue-spec-coverage': {
    module: 'commands/arcanum-split-issue/ArcanumSplitIssueSpecCoverage.js',
    method: 'run',
    context: 'repo'
  },
  'arcanum-split-issue-spec-flow-draft': {
    module: 'commands/arcanum-split-issue/ArcanumSplitIssueSpecFlowDraft.js',
    method: 'run',
    context: 'repo'
  },
  'arcanum-split-issue-spec-flow-link': {
    module: 'commands/arcanum-split-issue/ArcanumSplitIssueSpecFlowLink.js',
    method: 'run',
    context: 'repo'
  },
  'arcanum-split-issue-spec-flow-prompt': {
    module: 'commands/arcanum-split-issue/ArcanumSplitIssueSpecFlowPrompt.js',
    method: 'run',
    context: 'repo'
  },
  'arcanum-split-issue-spec-split-mode': {
    module: 'commands/arcanum-split-issue/ArcanumSplitIssueSpecSplitMode.js',
    method: 'run',
    context: 'repo'
  },
  'arcanum-update-run-update-check': {
    module: 'commands/arcanum-update/ArcanumUpdateRunUpdate.js',
    method: 'check',
    context: 'claude'
  },
  'arcanum-update-run-update-apply': {
    module: 'commands/arcanum-update/ArcanumUpdateRunUpdate.js',
    method: 'apply',
    context: 'claude'
  },
  'auto-fix-all-checkout-from-main': {
    module: 'commands/auto-fix-all/AutoFixAllCheckoutFromMain.js',
    method: 'run',
    context: 'repo'
  },
  'auto-fix-all-cleanup-artifacts': {
    module: 'commands/auto-fix-all/AutoFixAllCleanupArtifacts.js',
    method: 'run',
    context: 'repo'
  },
  'auto-fix-all-config-get': { module: 'commands/auto-fix-all/AutoFixAllConfig.js', method: 'get' },
  'auto-fix-all-config-is-enabled': { module: 'commands/auto-fix-all/AutoFixAllConfig.js', method: 'isEnabled' },
  'auto-fix-all-config-set': { module: 'commands/auto-fix-all/AutoFixAllConfig.js', method: 'set' },
  'auto-fix-all-config-toggle': { module: 'commands/auto-fix-all/AutoFixAllConfig.js', method: 'toggle' },
  'auto-fix-all-github-add-tag': {
    module: 'commands/auto-fix-all/AutoFixAllGithub.js',
    method: 'addTag',
    context: 'repo'
  },
  'auto-fix-all-github-cleanup-branch': {
    module: 'commands/auto-fix-all/AutoFixAllGithub.js',
    method: 'cleanupBranch',
    context: 'repo'
  },
  'auto-fix-all-github-has-label': {
    module: 'commands/auto-fix-all/AutoFixAllGithub.js',
    method: 'hasLabel',
    context: 'repo'
  },
  'auto-fix-all-github-pr-merge': {
    module: 'commands/auto-fix-all/AutoFixAllGithub.js',
    method: 'prMerge',
    context: 'repo'
  },
  'auto-fix-all-github-pr-number': {
    module: 'commands/auto-fix-all/AutoFixAllGithub.js',
    method: 'prNumber',
    context: 'repo'
  },
  'auto-fix-all-github-pr-state': {
    module: 'commands/auto-fix-all/AutoFixAllGithub.js',
    method: 'prState',
    context: 'repo'
  },
  'auto-fix-all-github-remove-tag': {
    module: 'commands/auto-fix-all/AutoFixAllGithub.js',
    method: 'removeTag',
    context: 'repo'
  },
  'auto-fix-all-queue-empty': {
    module: 'commands/auto-fix-all/AutoFixAllQueue.js',
    method: 'empty',
    context: 'repo',
    validateRepoPath: false
  },
  'auto-fix-all-queue-list': {
    module: 'commands/auto-fix-all/AutoFixAllQueue.js',
    method: 'list',
    context: 'repo',
    validateRepoPath: false
  },
  'auto-fix-all-queue-next': {
    module: 'commands/auto-fix-all/AutoFixAllQueue.js',
    method: 'next',
    context: 'repo',
    validateRepoPath: false
  },
  'auto-fix-all-queue-pop': {
    module: 'commands/auto-fix-all/AutoFixAllQueue.js',
    method: 'pop',
    context: 'repo',
    validateRepoPath: false
  },
  'auto-fix-all-queue-push': {
    module: 'commands/auto-fix-all/AutoFixAllQueue.js',
    method: 'push',
    context: 'repo'
  },
  'auto-fix-all-queue-save': {
    module: 'commands/auto-fix-all/AutoFixAllQueue.js',
    method: 'save',
    context: 'repo'
  },
  'auto-fix-all-queue-wait-next': {
    module: 'commands/auto-fix-all/AutoFixAllQueue.js',
    method: 'waitNext',
    context: 'repo',
    validateRepoPath: false
  },
  'auto-fix-all-reply-comment': {
    module: 'commands/auto-fix-all/AutoFixAllReplyComment.js',
    method: 'run',
    context: 'repo'
  },
  'auto-fix-all-resume-step': {
    module: 'commands/auto-fix-all/AutoFixAllResumeStep.js',
    method: 'run',
    context: 'repo'
  },
  'auto-fix-all-wait-ci': {
    module: 'commands/auto-fix-all/AutoFixAllWaitCi.js',
    method: 'run',
    context: 'repo'
  },
  'auto-fix-all-wait-ci-and-merge': {
    module: 'commands/auto-fix-all/AutoFixAllWaitCiAndMerge.js',
    method: 'run',
    context: 'repo'
  },
  'auto-fix-issue-commit-change': {
    module: 'commands/auto-fix-issue/AutoFixIssueCommitChange.js',
    method: 'run',
    context: 'repo'
  },
  'auto-fix-issue-github-info': {
    module: 'commands/auto-fix-issue/AutoFixIssueGithub.js',
    method: 'info',
    context: 'repo'
  },
  'auto-fix-issue-github-pr-create': {
    module: 'commands/auto-fix-issue/AutoFixIssueGithub.js',
    method: 'prCreate',
    context: 'repo'
  },
  'auto-fix-issue-github-pr-view': {
    module: 'commands/auto-fix-issue/AutoFixIssueGithub.js',
    method: 'prView',
    context: 'repo'
  },
  'auto-fix-issue-github-pr-ready': {
    module: 'commands/auto-fix-issue/AutoFixIssueGithub.js',
    method: 'prReady',
    context: 'repo'
  },
  'auto-fix-issue-list-plan-agents': {
    module: 'commands/auto-fix-issue/AutoFixIssueListPlanAgents.js',
    method: 'run'
  },
  'auto-fix-issue-list-plan-steps': {
    module: 'commands/auto-fix-issue/AutoFixIssueListPlanSteps.js',
    method: 'run'
  },
  'auto-fix-issue-run-checks': {
    module: 'commands/auto-fix-issue/AutoFixIssueRunChecks.js',
    method: 'run'
  },
  'auto-monitor-issue-pr-resolve-pr-number': {
    module: 'commands/auto-monitor-issue-pr/AutoMonitorIssuePrResolvePrNumber.js',
    method: 'run',
    context: 'repo'
  },
  'auto-monitor-pr-monitor-pr': {
    module: 'commands/auto-monitor-pr/AutoMonitorPrMonitorPr.js',
    method: 'run',
    context: 'repo'
  },
  'auto-new-issue-commit-issue': {
    module: 'commands/auto-new-issue/AutoNewIssueCommitIssue.js',
    method: 'run',
    context: 'repo'
  },
  'auto-plan-issue-auto-next': {
    module: 'commands/auto-plan-issue/AutoPlanIssueAutoNext.js',
    method: 'run',
    context: 'repo',
    validateRepoPath: false
  },
  'auto-plan-issue-commit-plan': {
    module: 'commands/auto-plan-issue/AutoPlanIssueCommitPlan.js',
    method: 'run',
    context: 'repo'
  },
  'capability-check': {
    module: 'commands/shared/CapabilityCheck.js',
    method: 'run',
    context: 'repo',
    validateRepoPath: false
  },
  'checkout-safe-branch': {
    module: 'commands/shared/SafeBranch.js',
    method: 'run',
    context: 'repo'
  },
  // dispatch-fixture-crash is logged like every other command — it
  // exists specifically to prove that InvocationLog#record runs and is
  // awaited before the command's own (crashing) module is invoked, so
  // logging survives a crash. See
  // docs/agents/plans/244-add-logs-to-native-nodejs-calls/node.md.
  // As of #342 this entry backs only the process-level crash-survival
  // proof in core/spec/bin/arcanum_spec.js, which spawns the real
  // bin/arcanum binary and has no mocking seam. dispatcher_spec.js's
  // unit-level crash-survival tests were decoupled from it — they now
  // anchor on auto-fix-all-config-get plus a mocked commandInstance() —
  // so do not reintroduce a unit-level dependency on this entry.
  'dispatch-fixture-crash': { module: 'commands/shared/DispatchFixture.js', method: 'crash' },
  'discuss-issue-confirm': { module: 'commands/discuss-issue/DiscussIssueConfirm.js', method: 'run' },
  'discuss-issue-render-issue': {
    module: 'commands/discuss-issue/DiscussIssueRenderIssue.js',
    method: 'run',
    context: 'repo'
  },
  'finish-report': {
    module: 'commands/shared/FinishReport.js',
    method: 'run',
    context: 'repo',
    validateRepoPath: false
  },
  'github-issue-create': {
    module: 'commands/shared/GithubIssue.js',
    method: 'create',
    context: 'repo'
  },
  'github-issue-fetch': {
    module: 'commands/shared/GithubIssue.js',
    method: 'fetchIssue',
    context: 'repo'
  },
  'github-issue-info': {
    module: 'commands/shared/GithubIssue.js',
    method: 'info',
    context: 'repo',
    validateRepoPath: false
  },
  'github-issue-mark-created': {
    module: 'commands/shared/GithubIssueMark.js',
    method: 'markCreated',
    context: 'repo',
    validateRepoPath: false
  },
  'github-issue-mark-enhancing': {
    module: 'commands/shared/GithubIssueMark.js',
    method: 'markEnhancing',
    context: 'repo',
    validateRepoPath: false
  },
  'github-issue-mark-planning': {
    module: 'commands/shared/GithubIssueMark.js',
    method: 'markPlanning',
    context: 'repo',
    validateRepoPath: false
  },
  'github-issue-mark-ready': {
    module: 'commands/shared/GithubIssueMark.js',
    method: 'markReady',
    context: 'repo',
    validateRepoPath: false
  },
  'github-issue-mark-refined': {
    module: 'commands/shared/GithubIssueMark.js',
    method: 'markRefined',
    context: 'repo',
    validateRepoPath: false
  },
  'github-issue-mark-split': {
    module: 'commands/shared/GithubIssueMark.js',
    method: 'markSplit',
    context: 'repo',
    validateRepoPath: false
  },
  'github-issue-update': {
    module: 'commands/shared/GithubIssue.js',
    method: 'update',
    context: 'repo',
    validateRepoPath: false
  },
  'init-claude-set-ci-ignored-patterns': {
    module: 'commands/init-claude/InitClaudeSetCiIgnoredPatterns.js',
    method: 'run',
    context: 'repo',
    validateRepoPath: false
  },
  'init-claude-set-next-step-auto': {
    module: 'commands/init-claude/InitClaudeSetNextStepAuto.js',
    method: 'run',
    context: 'repo',
    validateRepoPath: false
  },
  'init-claude-ensure-coauthor-policy': {
    module: 'commands/init-claude/InitClaudeEnsureCoauthorPolicy.js',
    method: 'run',
    context: 'repo',
    validateRepoPath: false
  },
  'init-claude-set-next-step-clear': {
    module: 'commands/init-claude/InitClaudeSetNextStepClear.js',
    method: 'run',
    context: 'repo',
    validateRepoPath: false
  },
  'init-claude-setup-docs-structure': {
    module: 'commands/init-claude/InitClaudeSetupDocsStructure.js',
    method: 'run',
    context: 'repo',
    validateRepoPath: false
  },
  'init-claude-setup-templates': {
    module: 'commands/init-claude/InitClaudeSetupTemplates.js',
    method: 'run',
    context: 'repo',
    validateRepoPath: false
  },
  'init-claude-stamp-arcanum-version': {
    module: 'commands/init-claude/InitClaudeStampArcanumVersion.js',
    method: 'run',
    context: 'repo',
    validateRepoPath: false
  },
  'init-claude-sync-labels': {
    module: 'commands/init-claude/InitClaudeSyncLabels.js',
    method: 'run',
    context: 'repo',
    validateRepoPath: false
  },
  'init-claude-write-label-config-add': {
    module: 'commands/init-claude/InitClaudeWriteLabelConfig.js',
    method: 'add',
    context: 'repo',
    validateRepoPath: false
  },
  'init-claude-write-label-config-remove': {
    module: 'commands/init-claude/InitClaudeWriteLabelConfig.js',
    method: 'remove',
    context: 'repo',
    validateRepoPath: false
  },
  'init-claude-write-label-config-replace': {
    module: 'commands/init-claude/InitClaudeWriteLabelConfig.js',
    method: 'replace',
    context: 'repo',
    validateRepoPath: false
  },
  'issue-body-push': { module: 'commands/shared/IssueBodyPush.js', method: 'run', context: 'repo' },
  'blocking-questions-read': { module: 'commands/shared/BlockingQuestions.js', method: 'read', context: 'repo' },
  'blocking-questions-resume': { module: 'commands/shared/BlockingQuestions.js', method: 'resume', context: 'repo' },
  'blocking-questions-write': { module: 'commands/shared/BlockingQuestions.js', method: 'write', context: 'repo' },
  'issue-state': {
    module: 'commands/shared/IssueState.js',
    method: 'run',
    context: 'repo'
  },
  'list-agents': {
    module: 'commands/shared/ListAgents.js',
    method: 'run',
    context: 'repo'
  },
  'monitor-issues-config-get': { module: 'commands/monitor-issues/MonitorIssuesConfig.js', method: 'get' },
  'monitor-issues-config-is-enabled': {
    module: 'commands/monitor-issues/MonitorIssuesConfig.js',
    method: 'isEnabled'
  },
  'monitor-issues-config-set': { module: 'commands/monitor-issues/MonitorIssuesConfig.js', method: 'set' },
  'monitor-issues-config-toggle': { module: 'commands/monitor-issues/MonitorIssuesConfig.js', method: 'toggle' },
  'monitor-issues-github-remove-tag': {
    module: 'commands/monitor-issues/MonitorIssuesGithub.js',
    method: 'removeTag',
    context: 'repo'
  },
  'monitor-issues-monitor-issues': {
    module: 'commands/monitor-issues/MonitorIssuesMonitorIssues.js',
    method: 'run',
    context: 'repo'
  },
  'monitor-issues-rewrite-queue-pop': {
    module: 'commands/monitor-issues/MonitorIssuesRewriteQueue.js',
    method: 'pop',
    context: 'repo',
    validateRepoPath: false
  },
  'monitor-issues-rewrite-queue-push': {
    module: 'commands/monitor-issues/MonitorIssuesRewriteQueue.js',
    method: 'push',
    context: 'repo',
    validateRepoPath: false
  },
  'next-step-prompt': { module: 'commands/shared/NextStepPrompt.js', method: 'run', context: 'none' },
  'permission-grant-add': { module: 'commands/shared/PermissionGrant.js', method: 'add', context: 'claude' },
  'resolve-and-fetch': {
    module: 'commands/shared/ResolveAndFetch.js',
    method: 'run',
    context: 'repo'
  },
  'resolve-id-and-file': {
    module: 'commands/shared/ResolveIdAndFile.js',
    method: 'run',
    context: 'repo'
  },
  'resolve-plan-paths': {
    module: 'commands/shared/ResolvePlanPaths.js',
    method: 'run',
    context: 'repo'
  },
  'issue-blockers': { module: 'commands/shared/IssueBlockers.js', method: 'run', context: 'repo' },
  'plan-recovery': { module: 'commands/shared/PlanRecovery.js', method: 'run', context: 'repo' },
  'spawn-issue': { module: 'commands/shared/SpawnIssue.js', method: 'run', context: 'repo' },
  'spec-dialogue': { module: 'commands/shared/SpecDialogue.js', method: 'run', context: 'repo' },
  'spec-drift': { module: 'commands/shared/SpecDrift.js', method: 'run', context: 'repo' },
  'spec-fold-check': { module: 'commands/shared/SpecFoldCheck.js', method: 'run', context: 'repo' },
  'spec-preflight': { module: 'commands/shared/SpecPreflight.js', method: 'run', context: 'repo' },
  'spec-resolve': { module: 'commands/shared/SpecResolve.js', method: 'run', context: 'repo' },
  'trusted-comments': { module: 'commands/shared/TrustedComments.js', method: 'run', context: 'repo' }
};
