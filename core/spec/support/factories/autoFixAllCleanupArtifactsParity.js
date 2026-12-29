import { execFile } from 'node:child_process';
import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';

const execFileAsync = promisify(execFile);
const REPO_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../../..');
const SHELL_SCRIPT = path.join(REPO_ROOT, 'auto-fix-all', 'scripts', 'cleanup_artifacts_shell.sh');
const NATIVE_BIN = path.join(REPO_ROOT, 'core', 'bin', 'arcanum');

const ISSUE_FILE = 'docs/agents/issues/999-test.md';
const PLAN_DIR = 'docs/agents/plans/999-test';
const ID = '999';
const MODEL_NAME = 'Node Agent';
const MODEL_EMAIL = 'node@example.com';
const ARCHITECT_EMAIL = 'architect@example.com';
const MODEL_LINE = `Co-Authored-By: ${MODEL_NAME} <${MODEL_EMAIL}>`;

/**
 * Create helpers for the cleanup-artifacts parity specs.
 * @param {function(): object} getEnv - returns the isolated process environment.
 * @returns {object} constants and fixture helpers shared by the parity specs.
 */
export function createCleanupArtifactsParity(getEnv) {
  /**
   * Run a cleanup-artifacts invocation (shell or native) and capture its
   * stdout/stderr/exit code.
   * @param {string[]} commandAndArgs - `[file, ...args]` to `execFile`.
   * @param {string} cwd - the directory to run the command in.
   * @returns {Promise<{stdout: string, stderr: string, code: number}>} the process result.
   */
  async function runCommand([file, ...args], cwd) {
    try {
      const { stdout, stderr } = await execFileAsync(file, args, { cwd, env: getEnv() });

      return { stdout, stderr, code: 0 };
    } catch (error) {
      return { stdout: error.stdout || '', stderr: error.stderr || '', code: error.code ?? 1 };
    }
  }

  /**
   * @param {string[]} args - the `git` arguments to run.
   * @param {string} cwd - the directory to run them in.
   * @returns {Promise<{stdout: string}>} the command's stdout.
   */
  async function git(args, cwd) {
    return execFileAsync('git', args, { cwd });
  }

  /**
   * Configure a fixture repo's committer identity via repo-local git
   * config, so commits are deterministic and independent of host config.
   * @param {string} repoPath - the fixture repo's local checkout path.
   * @returns {Promise<void>} resolves once configured.
   */
  async function configureIdentity(repoPath) {
    await git(['config', 'user.name', 'Test'], repoPath);
    await git(['config', 'user.email', 't@example.com'], repoPath);
  }

  /**
   * Normalize the abbreviated commit hash in `git commit` stdout.
   * @param {string} text - raw stdout from the command.
   * @returns {string} text with the hash replaced by a fixed placeholder.
   */
  function normalizeCommitHash(text) {
    return text.replace(/\[([^\]\s]+(?: \([^)]+\))?) [0-9a-f]{7,40}\]/, '[$1 <hash>]');
  }

  /**
   * Seed `repoPath` with tracked issue and plan artifacts, then push them.
   * @param {string} repoPath - the fixture repo's local checkout path.
   * @returns {Promise<void>} resolves once seeded and pushed.
   */
  async function seedArtifacts(repoPath) {
    await mkdir(path.dirname(path.join(repoPath, ISSUE_FILE)), { recursive: true });
    await mkdir(path.join(repoPath, PLAN_DIR), { recursive: true });
    await writeFile(path.join(repoPath, ISSUE_FILE), 'issue\n');
    await writeFile(path.join(repoPath, PLAN_DIR, 'plan.md'), 'plan\n');
    await git(['add', '-A'], repoPath);
    await git(['commit', '-m', 'seed planning artifacts'], repoPath);
    await git(['push', 'origin', 'main'], repoPath);
  }

  /**
   * Write a repo-tier config that stays untracked during cleanup.
   * @param {string} repoPath - the fixture repo's local checkout path.
   * @param {object} [gitConfig] - the `git` namespace to write.
   * @returns {Promise<void>} resolves once any config is written.
   */
  async function seedRepoConfig(repoPath, gitConfig) {
    if (!gitConfig) {
      return;
    }

    const dir = path.join(repoPath, '.claude', 'configuration');

    await mkdir(dir, { recursive: true });
    await writeFile(path.join(dir, 'arcanum-repo-config.json'), JSON.stringify({ git: gitConfig }));
  }

  return {
    ARCHITECT_EMAIL,
    ID,
    ISSUE_FILE,
    MODEL_EMAIL,
    MODEL_LINE,
    MODEL_NAME,
    NATIVE_BIN,
    PLAN_DIR,
    SHELL_SCRIPT,
    configureIdentity,
    git,
    normalizeCommitHash,
    runCommand,
    seedArtifacts,
    seedRepoConfig
  };
}
