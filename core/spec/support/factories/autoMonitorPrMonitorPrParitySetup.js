import path from 'node:path';
import { NATIVE_BIN, REPO_ROOT, FAKE_FETCH_PRELOAD, git, runCommand, seedOriginUrl } from '../utils/runCommand.js';
import { createFakeGhBin } from '../utils/fakeGhBin.js';
import { createGitFixtureRepo } from '../utils/gitFixtureRepo.js';
import { seedEnv } from '../utils/parityEnv.js';

// Shared setup for the "auto-monitor-pr-monitor-pr" parity specs (issue
// #436) — see docs/agents/architecture/script-engine.md's
// "output/exit-code contract" and
// docs/agents/plans/436-migrate-auto-monitor-pr-monitor-pr-entrypoint-to-native-node-js/node.md's
// "Shared contracts". Mirrors autoFixAllWaitCiParitySetup.js's
// argument-based-`gh`-stub shape (extended in `fakeGhBin.js` itself, per
// node/06's own note, rather than duplicating a whole new stubbing
// mechanism) plus autoMonitorIssuePrResolvePrNumberParitySetup.js's
// two-independent-fixture-repos convention.
//
// `PR_OWNER` resolution goes through the checked-out repo's own
// `user.ghuser` git config value (native's `GithubToken#ghUser`, the
// shell's `get_gh_user`) — `seedGithubLikeRepo` sets it to `OWNER` on
// both sides so every scenario below can freely author comments/reviews
// "from" that login.

const FAKE_GITHUB_URL = 'https://github.com/darthjee/arcanum-monitor-pr-fixture.git';

/** The GitHub login every scenario treats as the PR's owner. */
export const OWNER = 'darthjee';

/**
 * Default per-spec Jasmine timeout for `itMatchesShellForState` scenarios
 * that don't pass their own. Each scenario spawns the real bash
 * implementation plus a native Node process and builds two git fixture
 * repos, which routinely exceeds Jasmine's 5000ms default on slower CI
 * runners even with no lock contention involved.
 */
export const DEFAULT_PARITY_TIMEOUT_MS = 30000;

/** The pull request number used by every scenario below. */
export const PR_NUMBER = '7';

/** `auto-monitor-pr/scripts/monitor_pr_shell.sh`'s path — run directly, never through the `monitor_pr.sh` engine_dispatch shim. */
export const SHELL_SCRIPT = path.join(REPO_ROOT, 'auto-monitor-pr', 'scripts', 'monitor_pr_shell.sh');

/**
 * Rewrites `repo.repoPath`'s `origin` remote to a github.com-shaped URL
 * and sets `user.ghuser` to `OWNER`, so both `get_gh_user`/`GithubToken#ghUser`
 * resolve `PR_OWNER` identically on both sides. Both sides push the current
 * branch on every pass and tolerate a failure, so the push URL points at a
 * missing local path: the push fails offline instead of reaching the real
 * github.com. A successful push would print `git push -u`'s tracking notice
 * on the shell side's stdout only.
 * @param {{repoPath: string, remotePath: string}} repo - the fixture repo.
 * @returns {Promise<void>} resolves once seeded.
 */
export async function seedGithubLikeRepo(repo) {
  await seedOriginUrl(repo.repoPath, FAKE_GITHUB_URL);
  await git(['remote', 'set-url', '--push', 'origin', `${repo.remotePath}.missing`], repo.repoPath);
  await git(['config', 'user.ghuser', OWNER], repo.repoPath);
}

/**
 * Orchestrates the setup shared by every scenario below: a fake `gh`
 * binary, two independent fixture repos both rewritten to a
 * github.com-shaped `origin` with `user.ghuser` set to `OWNER`, plus a
 * matched pair of shell/native env objects.
 * @param {object} [scenario] - the scenario's shell/native env var overrides.
 * @param {object} [scenario.ghVars] - `FAKE_GH_*` overrides, for the shell side.
 * @param {object} [scenario.fetchVars] - `FAKE_FETCH_*` overrides, for the native side.
 * @returns {Promise<{shellRepo: object, nativeRepo: object, shellEnv: object, nativeEnv: object, cleanup: Function}>}
 *   the built fixtures, ready for `runPair`, plus a `cleanup()` that
 *   tears all of them down together.
 */
export async function setupParityTest({ ghVars, fetchVars } = {}) {
  const fakeGh = await createFakeGhBin();
  const shellRepo = await createGitFixtureRepo();
  const nativeRepo = await createGitFixtureRepo();

  await Promise.all([seedGithubLikeRepo(shellRepo), seedGithubLikeRepo(nativeRepo)]);

  const fakeGhEnv = { ...process.env, PATH: `${fakeGh.binDir}:${process.env.PATH}` };
  const { shellEnv, nativeEnv } = seedEnv(fakeGhEnv, {
    ghVars: { FAKE_GH_PR_NUMBER: PR_NUMBER, ...ghVars },
    fetchVars,
    fakeFetchMode: 'monitor-pr'
  });

  return {
    shellRepo,
    nativeRepo,
    shellEnv,
    nativeEnv,
    cleanup: () => Promise.all([shellRepo.cleanup(), nativeRepo.cleanup(), fakeGh.cleanup()])
  };
}

/**
 * Run `monitor_pr_shell.sh`/`core/bin/arcanum auto-monitor-pr-monitor-pr`
 * on both sides, against `PR_NUMBER` and an optional `--issue-id`.
 * @param {{repoPath: string}} shellRepo - the shell side's fixture repo.
 * @param {{repoPath: string}} nativeRepo - the native side's fixture repo.
 * @param {object} [shellEnv] - the shell invocation's environment.
 * @param {object} [nativeEnv] - the native invocation's environment.
 * @param {string} [issueId] - the `--issue-id` value, omitted entirely
 *   (legacy per-PR-file state shape) when not given.
 * @returns {Promise<{shell: object, native: object}>} both sides' results.
 */
export async function runPair(shellRepo, nativeRepo, shellEnv = process.env, nativeEnv = process.env, issueId) {
  const flags = ['--pr-number', PR_NUMBER, ...(issueId ? ['--issue-id', issueId] : [])];
  const shell = await runCommand([SHELL_SCRIPT, shellRepo.repoPath, ...flags], shellRepo.repoPath, shellEnv);
  const native = await runCommand(
    [
      process.execPath, '--import', FAKE_FETCH_PRELOAD, NATIVE_BIN,
      'auto-monitor-pr-monitor-pr', nativeRepo.repoPath, ...flags
    ],
    nativeRepo.repoPath,
    nativeEnv
  );

  return { shell, native };
}

/**
 * Registers an `it()` that builds a parity scenario via `setupParityTest`,
 * runs both sides via `runPair`, and asserts byte-identical stdout/exit
 * code plus the scenario's expected stdout. Replaces the
 * `setupParityTest` → `runPair` → 4-`expect`s → `cleanup` block
 * previously re-authored per spec file.
 * @param {string} description - the `it()` description.
 * @param {object} scenario - the scenario.
 * @param {object} [scenario.ghVars] - `FAKE_GH_*` overrides, for the shell side.
 * @param {object} [scenario.fetchVars] - `FAKE_FETCH_*` overrides, for the native side.
 * @param {string} [scenario.issueId] - the `--issue-id` value, omitted for the legacy per-PR-file shape.
 * @param {string} scenario.expectedStdout - the expected shared stdout value.
 * @param {number} [scenario.timeout] - Jasmine's per-spec timeout override; defaults to `DEFAULT_PARITY_TIMEOUT_MS`.
 * @returns {void}
 */
export function itMatchesShellForState(description, { ghVars, fetchVars, issueId, expectedStdout, timeout = DEFAULT_PARITY_TIMEOUT_MS } = {}) {
  it(description, async () => {
    const ctx = await setupParityTest({ ghVars, fetchVars });

    try {
      const { shell, native } = await runPair(ctx.shellRepo, ctx.nativeRepo, ctx.shellEnv, ctx.nativeEnv, issueId);

      expect(native.stdout).toEqual(shell.stdout);
      expect(native.code).toEqual(shell.code);
      expect(shell.code).toEqual(0);
      expect(shell.stdout).toEqual(expectedStdout);
    } finally {
      await ctx.cleanup();
    }
  }, timeout);
}
