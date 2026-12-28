import { execFile } from 'node:child_process';
import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { promisify } from 'node:util';
import { createGitFixtureRepo } from '../utils/gitFixtureRepo.js';
import { isolateGlobalConfig } from '../utils/isolatedGlobalConfig.js';
import { NATIVE_BIN, runCommand } from '../utils/runCommand.js';

// Shared setup of the three commit parity spec directories under
// `core/spec/bin/` (`autoPlanIssueCommitPlanParity`,
// `autoNewIssueCommitIssueParity` and `autoFixIssueCommitChangeParity`)
// — see docs/agents/architecture/script-engine.md's "output/exit-code
// contract". Each runs a `*_shell.sh` script directly (NOT through its
// engine_dispatch shim — so the test isn't circular) and the matching
// `core/bin/arcanum` command against equivalent inputs/repo state,
// asserting byte-identical stdout and exit code.
//
// Each fixture repo gets its identity set via `git config user.*`, same
// as `commit.gpgsign` already is in `createGitFixtureRepo`: with "HOME
// is present in process.env when invoked natively", both sides resolve
// the committer's identity the same way regardless.
//
// Neither side redirects `git commit`'s own stdout, so every non-error
// case's stdout is genuinely non-empty on both — `git commit`'s own
// `[branch hash] subject` summary block, relayed verbatim for parity.
// The one inherently non-deterministic part of that block — the
// abbreviated commit hash, necessarily distinct per fixture repo — is
// normalized out via `normalizeCommitHash` before comparison.

const execFileAsync = promisify(execFile);

/** The issue id every commit parity case commits for. */
export const ID = '999';

/** The model coauthor name passed to both sides. */
export const MODEL_NAME = 'Node Agent';

/** The model coauthor email passed to both sides. */
export const MODEL_EMAIL = 'node@example.com';

/**
 * @param {string[]} args - the `git` arguments to run.
 * @param {string} cwd - the directory to run them in.
 * @returns {Promise<string>} the command's stdout.
 */
export async function git(args, cwd) {
  const { stdout } = await execFileAsync('git', args, { cwd });

  return stdout;
}

/**
 * Configure a fixture repo's committer identity via repo-local git
 * config (not `GIT_AUTHOR_*`/`GIT_COMMITTER_*` env overrides), so `git
 * commit` succeeds deterministically regardless of the host's global
 * `~/.gitconfig`.
 * @param {string} repoPath - the fixture repo's local checkout path.
 * @returns {Promise<void>} resolves once configured.
 */
export async function configureIdentity(repoPath) {
  await git(['config', 'user.name', 'Test'], repoPath);
  await git(['config', 'user.email', 't@example.com'], repoPath);
}

/**
 * Neutralize the one genuinely non-deterministic substring in `git
 * commit`'s own stdout summary — its abbreviated commit hash, which
 * necessarily differs between the shell run's commit and the native
 * run's commit even given otherwise-identical repo state, since each
 * side commits into its own isolated fixture repo.
 * @param {string} text - raw stdout to normalize.
 * @returns {string} `text` with any `[<branch> <hash>]`-shaped commit
 *   hash replaced by a fixed placeholder.
 */
export function normalizeCommitHash(text) {
  return text.replace(/\[([^\]\s]+(?: \([^)]+\))?) [0-9a-f]{7,40}\]/, '[$1 <hash>]');
}

/**
 * Read the last commit's message on both sides.
 * @param {{repoPath: string}} shellRepo - the shell side's fixture repo.
 * @param {{repoPath: string}} nativeRepo - the native side's fixture repo.
 * @returns {Promise<string[]>} `[shellLog, nativeLog]`.
 */
export async function lastCommitLogs(shellRepo, nativeRepo) {
  return Promise.all([shellRepo, nativeRepo].map(
    ({ repoPath }) => git(['log', '-1', '--format=%s%n%n%b'], repoPath)
  ));
}

/**
 * Create the implementation plan directory a `commit-plan` invocation
 * is expected to stage/commit, with a single file underneath so `git
 * add` has something to pick up.
 * @param {string} repoPath - the fixture repo's local checkout path.
 * @returns {Promise<string>} the created plan directory's absolute
 *   path.
 */
export async function createPlanDir(repoPath) {
  const planDir = path.join(repoPath, 'docs', 'agents', 'plans', '999-some-plan');

  await mkdir(planDir, { recursive: true });
  await writeFile(path.join(planDir, 'plan.md'), '# Plan\n');

  return planDir;
}

/**
 * Create the issue file a `commit-issue` invocation is expected to
 * stage/commit.
 * @param {string} repoPath - the fixture repo's local checkout path.
 * @returns {Promise<string>} the created issue file's absolute path.
 */
export async function createIssueFile(repoPath) {
  const issueDir = path.join(repoPath, 'docs', 'agents', 'issues');
  const filePath = path.join(issueDir, '999-some-issue.md');

  await mkdir(issueDir, { recursive: true });
  await writeFile(filePath, '# Issue\n');

  return filePath;
}

/**
 * Stage a tracked, uncommitted file change in `repoPath`, so a
 * commit-change run against it has something to commit.
 * @param {string} repoPath - the fixture repo's local checkout path.
 * @returns {Promise<void>} resolves once staged.
 */
export async function stageChange(repoPath) {
  await writeFile(path.join(repoPath, 'CHANGED.md'), 'changed\n');
  await git(['add', 'CHANGED.md'], repoPath);
}

/**
 * Isolate the global config tier and build the helpers running one
 * commit entrypoint on both sides. Registers hooks (see
 * `isolateGlobalConfig`), so call it inside a `describe`.
 * @param {object} options - the entrypoint under test.
 * @param {string} options.shellScript - the `*_shell.sh` script path.
 * @param {string} options.command - the `core/bin/arcanum` command name.
 * @returns {{runBoth: Function, withRepoPair: Function}} `runBoth`
 *   and `withRepoPair`.
 */
export function commitParitySetup({ shellScript, command }) {
  const env = isolateGlobalConfig();

  /**
   * Run shell then native, each with its own repo path and arguments.
   * @param {string} shellPath - the shell side's repo path (and cwd).
   * @param {string} nativePath - the native side's repo path (and cwd).
   * @param {string[]} shellArgs - the shell arguments after the repo path.
   * @param {string[]} [nativeArgs] - the native ones, when they differ.
   * @returns {Promise<{shell: object, native: object}>} both results.
   */
  const runBoth = async (shellPath, nativePath, shellArgs, nativeArgs = shellArgs) => {
    const shell = await runCommand([shellScript, shellPath, ...shellArgs], shellPath, env());
    const native = await runCommand(
      [process.execPath, NATIVE_BIN, command, nativePath, ...nativeArgs], nativePath, env()
    );

    return { shell, native };
  };

  /**
   * Build a fresh shell and native repo pair with a committer identity,
   * seed both, run `check`, then remove both repos.
   * @param {Function} seed - `(repoPath) => Promise<*>`, run per side.
   * @param {Function} check - `({ shellRepo, nativeRepo, shellSeed,
   *   nativeSeed }) => Promise<void>`.
   * @returns {Promise<void>} resolves once checked and cleaned up.
   */
  const withRepoPair = async (seed, check) => {
    const shellRepo = await createGitFixtureRepo();
    const nativeRepo = await createGitFixtureRepo();

    try {
      await Promise.all([configureIdentity(shellRepo.repoPath), configureIdentity(nativeRepo.repoPath)]);
      const [shellSeed, nativeSeed] = await Promise.all([seed(shellRepo.repoPath), seed(nativeRepo.repoPath)]);

      await check({ shellRepo, nativeRepo, shellSeed, nativeSeed });
    } finally {
      await Promise.all([shellRepo.cleanup(), nativeRepo.cleanup()]);
    }
  };

  return { runBoth, withRepoPair };
}
