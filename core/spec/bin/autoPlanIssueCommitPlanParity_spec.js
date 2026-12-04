import { execFile } from 'node:child_process';
import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';
import { detachHead, expectDetachedHeadRefusal, snapshotRepoState } from '../support/utils/detachedHead.js';
import { createGitFixtureRepo } from '../support/utils/gitFixtureRepo.js';
import { isolateGlobalConfig } from '../support/utils/isolatedGlobalConfig.js';
import { createTempDir, removeTempDir } from '../support/utils/tempDir.js';

// Parity test for the "auto-plan-issue-commit-plan" migrated entrypoint
// (issue #449) — see docs/agents/architecture/script-engine.md's
// "output/exit-code contract" and
// docs/agents/plans/449-migrate-auto-plan-issue-commit-plan-entrypoint-to-native-node-js/node.md's
// "Shared contracts". Runs
// auto-plan-issue/scripts/commit_plan_shell.sh (directly, NOT through
// the auto-plan-issue/scripts/commit_plan.sh engine_dispatch shim — so
// this test isn't circular) and `core/bin/arcanum
// auto-plan-issue-commit-plan` against equivalent inputs/repo state,
// asserting byte-identical stdout and exit code.
//
// Each fixture repo gets its identity set via `git config user.*`, same
// as `commit.gpgsign` already is in `createGitFixtureRepo` — matching
// this migration's Notes ("HOME is present in process.env when invoked
// natively"), both scripts resolve the committer's identity the same
// way regardless.
//
// Neither commit_plan_shell.sh nor the native side redirects `git
// commit`'s own stdout, so every non-error case's stdout is genuinely
// non-empty on both sides — `git commit`'s own `[branch hash] subject`
// summary block, relayed verbatim for parity. The one inherently
// non-deterministic part of that block — the abbreviated commit hash,
// necessarily distinct per fixture repo — is normalized out via
// `normalizeCommitHash` before comparison.

const execFileAsync = promisify(execFile);

// Set inside the top-level `describe` (see `isolateGlobalConfig`), so
// neither side reads the developer's real global config tier.
let isolatedEnv;

const REPO_ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', '..', '..');
const SHELL_SCRIPT = path.join(REPO_ROOT, 'auto-plan-issue', 'scripts', 'commit_plan_shell.sh');
const NATIVE_BIN = path.join(REPO_ROOT, 'core', 'bin', 'arcanum');

const ID = '999';
const MODEL_NAME = 'Node Agent';
const MODEL_EMAIL = 'node@example.com';
const AGENT_NAME = 'architect';
const AGENT_EMAIL = `${AGENT_NAME}@example.com`;

/**
 * Run a commit-plan invocation (shell or native) and capture its
 * stdout/stderr/exit code.
 * @param {string[]} commandAndArgs - `[file, ...args]` to `execFile`.
 * @param {string} cwd - the directory to run the command in.
 * @returns {Promise<{stdout: string, stderr: string, code: number}>} the process result.
 */
async function runCommand([file, ...args], cwd) {
  try {
    const { stdout, stderr } = await execFileAsync(file, args, { cwd, env: isolatedEnv() });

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
 * config (not `GIT_AUTHOR_*`/`GIT_COMMITTER_*` env overrides), so `git
 * commit` succeeds deterministically regardless of the host's global
 * `~/.gitconfig`.
 * @param {string} repoPath - the fixture repo's local checkout path.
 * @returns {Promise<void>} resolves once configured.
 */
async function configureIdentity(repoPath) {
  await git(['config', 'user.name', 'Test'], repoPath);
  await git(['config', 'user.email', 't@example.com'], repoPath);
}

/**
 * Create the implementation plan directory a `commit-plan` invocation
 * is expected to stage/commit, with a single file underneath so `git
 * add` has something to pick up.
 * @param {string} repoPath - the fixture repo's local checkout path.
 * @returns {Promise<string>} the created plan directory's absolute
 *   path.
 */
async function createPlanDir(repoPath) {
  const planDir = path.join(repoPath, 'docs', 'agents', 'plans', '999-some-plan');

  await mkdir(planDir, { recursive: true });
  await writeFile(path.join(planDir, 'plan.md'), '# Plan\n');

  return planDir;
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
function normalizeCommitHash(text) {
  return text.replace(/\[([^\]\s]+(?: \([^)]+\))?) [0-9a-f]{7,40}\]/, '[$1 <hash>]');
}

describe('auto-plan-issue-commit-plan parity (shell vs. native)', () => {
  isolatedEnv = isolateGlobalConfig();

  describe('happy path', () => {
    it('matches shell exit code and stdout, and produces the same commit message', async () => {
      const shellRepo = await createGitFixtureRepo();
      const nativeRepo = await createGitFixtureRepo();

      try {
        await Promise.all([configureIdentity(shellRepo.repoPath), configureIdentity(nativeRepo.repoPath)]);
        const [shellPlanDir, nativePlanDir] = await Promise.all([
          createPlanDir(shellRepo.repoPath),
          createPlanDir(nativeRepo.repoPath)
        ]);

        const shell = await runCommand(
          [SHELL_SCRIPT, shellRepo.repoPath, shellPlanDir, ID, MODEL_NAME, MODEL_EMAIL], shellRepo.repoPath
        );
        const native = await runCommand(
          [
            process.execPath, NATIVE_BIN, 'auto-plan-issue-commit-plan',
            nativeRepo.repoPath, nativePlanDir, ID, MODEL_NAME, MODEL_EMAIL
          ],
          nativeRepo.repoPath
        );

        expect(normalizeCommitHash(native.stdout)).toEqual(normalizeCommitHash(shell.stdout));
        expect(native.code).toEqual(shell.code);
        expect(shell.code).toEqual(0);
        expect(shell.stdout).toContain('docs(plan): add implementation plan (issue #999)');

        const [shellLog, nativeLog] = await Promise.all([
          git(['log', '-1', '--format=%s%n%n%b'], shellRepo.repoPath),
          git(['log', '-1', '--format=%s%n%n%b'], nativeRepo.repoPath)
        ]);

        expect(nativeLog.stdout).toEqual(shellLog.stdout);
        expect(shellLog.stdout).toContain('Co-Authored-By: Node Agent <node@example.com>');
        expect(shellLog.stdout).toContain('Co-Authored-By: architect agent <node@example.com>');
      } finally {
        await Promise.all([shellRepo.cleanup(), nativeRepo.cleanup()]);
      }
    });
  });

  describe('model_coauthor_omitted=true (via repo-local config)', () => {
    [
      {
        title: 'omits the model Co-Authored-By trailer, keeping a configured agent trailer, identically on both sides',
        gitConfig: { agents: { [AGENT_NAME]: AGENT_EMAIL } },
        expectAgentTrailer: true
      },
      {
        title: 'omits every Co-Authored-By trailer when the agent email falls back to the model email',
        gitConfig: {},
        expectAgentTrailer: false
      }
    ].forEach(({ title, gitConfig, expectAgentTrailer }) => {
      it(title, async () => {
        const shellRepo = await createGitFixtureRepo();
        const nativeRepo = await createGitFixtureRepo();

        try {
          await Promise.all([configureIdentity(shellRepo.repoPath), configureIdentity(nativeRepo.repoPath)]);
          const [shellPlanDir, nativePlanDir] = await Promise.all([
            createPlanDir(shellRepo.repoPath),
            createPlanDir(nativeRepo.repoPath)
          ]);
          await Promise.all([
            mkdir(path.join(shellRepo.repoPath, '.claude', 'configuration'), { recursive: true }),
            mkdir(path.join(nativeRepo.repoPath, '.claude', 'configuration'), { recursive: true })
          ]);
          const repoConfig = JSON.stringify({ git: { omit_model_coauthor: true, ...gitConfig } });

          await Promise.all([
            writeFile(
              path.join(shellRepo.repoPath, '.claude', 'configuration', 'arcanum-repo-config.json'), repoConfig
            ),
            writeFile(
              path.join(nativeRepo.repoPath, '.claude', 'configuration', 'arcanum-repo-config.json'), repoConfig
            )
          ]);

          const shell = await runCommand(
            [SHELL_SCRIPT, shellRepo.repoPath, shellPlanDir, ID, MODEL_NAME, MODEL_EMAIL], shellRepo.repoPath
          );
          const native = await runCommand(
            [
              process.execPath, NATIVE_BIN, 'auto-plan-issue-commit-plan',
              nativeRepo.repoPath, nativePlanDir, ID, MODEL_NAME, MODEL_EMAIL
            ],
            nativeRepo.repoPath
          );

          expect(normalizeCommitHash(native.stdout)).toEqual(normalizeCommitHash(shell.stdout));
          expect(native.code).toEqual(shell.code);
          expect(shell.code).toEqual(0);

          const [shellLog, nativeLog] = await Promise.all([
            git(['log', '-1', '--format=%s%n%n%b'], shellRepo.repoPath),
            git(['log', '-1', '--format=%s%n%n%b'], nativeRepo.repoPath)
          ]);

          expect(nativeLog.stdout).toEqual(shellLog.stdout);
          expect(shellLog.stdout).not.toContain(`Co-Authored-By: ${MODEL_NAME}`);
          if (expectAgentTrailer) {
            expect(shellLog.stdout).toContain(`Co-Authored-By: ${AGENT_NAME} agent <${AGENT_EMAIL}>`);
          } else {
            expect(shellLog.stdout).not.toContain('Co-Authored-By:');
          }
        } finally {
          await Promise.all([shellRepo.cleanup(), nativeRepo.cleanup()]);
        }
      });
    });
  });

  describe('plan_dir does not exist on disk (hard failure)', () => {
    it('matches shell exit code and stderr-driven stdout emptiness', async () => {
      const shellRepo = await createGitFixtureRepo();
      const nativeRepo = await createGitFixtureRepo();

      try {
        await Promise.all([configureIdentity(shellRepo.repoPath), configureIdentity(nativeRepo.repoPath)]);

        const missingPlanDir = path.join(shellRepo.repoPath, 'docs', 'agents', 'plans', 'does-not-exist');
        const missingNativePlanDir = path.join(nativeRepo.repoPath, 'docs', 'agents', 'plans', 'does-not-exist');

        const shell = await runCommand(
          [SHELL_SCRIPT, shellRepo.repoPath, missingPlanDir, ID, MODEL_NAME, MODEL_EMAIL], shellRepo.repoPath
        );
        const native = await runCommand(
          [
            process.execPath, NATIVE_BIN, 'auto-plan-issue-commit-plan',
            nativeRepo.repoPath, missingNativePlanDir, ID, MODEL_NAME, MODEL_EMAIL
          ],
          nativeRepo.repoPath
        );

        expect(native.stdout).toEqual(shell.stdout);
        expect(native.code).toEqual(shell.code);
        expect(shell.code).not.toEqual(0);
        expect(shell.stdout).toEqual('');
      } finally {
        await Promise.all([shellRepo.cleanup(), nativeRepo.cleanup()]);
      }
    });
  });

  describe('--extra-path', () => {
    const SPEC_A = 'docs/agents/specs/my-spec/specs.md';
    const SPEC_B = 'docs/agents/specs/my-spec/dialogue.md';

    /**
     * Seed the two spec files an `--extra-path` invocation may stage.
     * @param {string} repoPath - the fixture repo's local checkout path.
     * @returns {Promise<void>} resolves once written.
     */
    const seedSpecs = async (repoPath) => {
      await mkdir(path.join(repoPath, 'docs', 'agents', 'specs', 'my-spec'), { recursive: true });
      await writeFile(path.join(repoPath, SPEC_A), '# Spec\n');
      await writeFile(path.join(repoPath, SPEC_B), '# Dialogue\n');
    };

    /**
     * @param {string} repoPath - the fixture repo's local checkout path.
     * @returns {Promise<string>} the sorted file names of `HEAD`'s commit.
     */
    const committedFiles = async (repoPath) => (
      await git(['show', '--name-only', '--format=', 'HEAD'], repoPath)
    ).stdout;

    /**
     * Run shell and native against equivalent fixture repos.
     * @param {string[]} extraArgs - the `--extra-path` arguments to append.
     * @param {Function} check - `({ shell, native, shellRepo, nativeRepo, shellHead, nativeHead })` assertions.
     * @returns {Promise<void>} resolves once the checks ran and the repos were cleaned.
     */
    const withBothSides = async (extraArgs, check) => {
      const shellRepo = await createGitFixtureRepo();
      const nativeRepo = await createGitFixtureRepo();

      try {
        await Promise.all([configureIdentity(shellRepo.repoPath), configureIdentity(nativeRepo.repoPath)]);
        const [shellPlanDir, nativePlanDir] = await Promise.all([
          createPlanDir(shellRepo.repoPath),
          createPlanDir(nativeRepo.repoPath)
        ]);
        await Promise.all([seedSpecs(shellRepo.repoPath), seedSpecs(nativeRepo.repoPath)]);
        const [shellHead, nativeHead] = await Promise.all([
          git(['rev-parse', 'HEAD'], shellRepo.repoPath),
          git(['rev-parse', 'HEAD'], nativeRepo.repoPath)
        ]);

        const shell = await runCommand(
          [SHELL_SCRIPT, shellRepo.repoPath, shellPlanDir, ID, MODEL_NAME, MODEL_EMAIL, ...extraArgs],
          shellRepo.repoPath
        );
        const native = await runCommand(
          [
            process.execPath, NATIVE_BIN, 'auto-plan-issue-commit-plan',
            nativeRepo.repoPath, nativePlanDir, ID, MODEL_NAME, MODEL_EMAIL, ...extraArgs
          ],
          nativeRepo.repoPath
        );

        await check({
          shell,
          native,
          shellRepo,
          nativeRepo,
          shellHead: shellHead.stdout,
          nativeHead: nativeHead.stdout
        });
      } finally {
        await Promise.all([shellRepo.cleanup(), nativeRepo.cleanup()]);
      }
    };

    [
      { title: 'one extra path', extraArgs: ['--extra-path', SPEC_A], files: [SPEC_A] },
      {
        title: 'two extra paths',
        extraArgs: ['--extra-path', SPEC_A, '--extra-path', SPEC_B],
        files: [SPEC_A, SPEC_B]
      }
    ].forEach(({ title, extraArgs, files }) => {
      it(`commits ${title} together with the plan, identically on both sides`, async () => {
        await withBothSides(extraArgs, async ({ shell, native, shellRepo, nativeRepo }) => {
          expect(normalizeCommitHash(native.stdout)).toEqual(normalizeCommitHash(shell.stdout));
          expect(native.code).toEqual(shell.code);
          expect(shell.code).toEqual(0);

          const [shellLog, nativeLog, shellFiles, nativeFiles] = await Promise.all([
            git(['log', '-1', '--format=%s%n%n%b'], shellRepo.repoPath),
            git(['log', '-1', '--format=%s%n%n%b'], nativeRepo.repoPath),
            committedFiles(shellRepo.repoPath),
            committedFiles(nativeRepo.repoPath)
          ]);

          expect(nativeLog.stdout).toEqual(shellLog.stdout);
          expect(nativeFiles).toEqual(shellFiles);
          expect(shellFiles).toContain('docs/agents/plans/999-some-plan/plan.md');
          files.forEach((file) => expect(shellFiles).toContain(file));
        });
      });
    });

    [
      { title: 'is outside docs/agents/specs/', extraArgs: ['--extra-path', 'docs/agents/plans/999-some-plan/plan.md'] },
      { title: 'has a ".." segment', extraArgs: ['--extra-path', 'docs/agents/specs/../plans/999-some-plan/plan.md'] },
      { title: 'is absolute', extraArgs: ['--extra-path', '/etc/hosts'] },
      { title: 'does not exist', extraArgs: ['--extra-path', 'docs/agents/specs/my-spec/missing.md'] },
      { title: 'is valid but follows an invalid one', extraArgs: ['--extra-path', '/etc/hosts', '--extra-path', SPEC_A] },
      { title: 'is a flag without a value', extraArgs: ['--extra-path'] },
      { title: 'is an unknown trailing argument', extraArgs: ['--bogus', 'x'] }
    ].forEach(({ title, extraArgs }) => {
      it(`rejects an extra argument that ${title} identically, staging and committing nothing`, async () => {
        await withBothSides(extraArgs, async ({ shell, native, shellRepo, nativeRepo, shellHead, nativeHead }) => {
          expect(native.stdout).toEqual(shell.stdout);
          expect(native.code).toEqual(shell.code);
          expect(shell.code).toEqual(1);
          expect(shell.stdout).toEqual('');

          for (const [repo, head] of [[shellRepo, shellHead], [nativeRepo, nativeHead]]) {
            expect((await git(['rev-parse', 'HEAD'], repo.repoPath)).stdout).toEqual(head);
            expect((await git(['diff', '--cached', '--name-only'], repo.repoPath)).stdout).toEqual('');
          }
        });
      });
    });
  });

  describe('on a detached HEAD (refusal, issue #947)', () => {
    it('refuses identically on both sides, leaving HEAD, the index, the working tree and the remote untouched', async () => {
      const shellRepo = await createGitFixtureRepo();
      const nativeRepo = await createGitFixtureRepo();

      try {
        await Promise.all([configureIdentity(shellRepo.repoPath), configureIdentity(nativeRepo.repoPath)]);
        const [shellPlanDir, nativePlanDir] = await Promise.all([
          createPlanDir(shellRepo.repoPath),
          createPlanDir(nativeRepo.repoPath)
        ]);
        await Promise.all([detachHead(shellRepo.repoPath), detachHead(nativeRepo.repoPath)]);
        const [shellBefore, nativeBefore] = await Promise.all([
          snapshotRepoState(shellRepo), snapshotRepoState(nativeRepo)
        ]);

        const shell = await runCommand(
          [SHELL_SCRIPT, shellRepo.repoPath, shellPlanDir, ID, MODEL_NAME, MODEL_EMAIL], shellRepo.repoPath
        );
        const native = await runCommand(
          [
            process.execPath, NATIVE_BIN, 'auto-plan-issue-commit-plan',
            nativeRepo.repoPath, nativePlanDir, ID, MODEL_NAME, MODEL_EMAIL
          ],
          nativeRepo.repoPath
        );

        expectDetachedHeadRefusal({ shell, native });
        expect(await snapshotRepoState(shellRepo)).toEqual(shellBefore);
        expect(await snapshotRepoState(nativeRepo)).toEqual(nativeBefore);
      } finally {
        await Promise.all([shellRepo.cleanup(), nativeRepo.cleanup()]);
      }
    });

    it(
      'never pushes a local main that is ahead of origin/main when detached at origin/main (the incident)',
      async () => {
        const shellRepo = await createGitFixtureRepo();
        const nativeRepo = await createGitFixtureRepo();

        /**
         * Commit once on local `main` without pushing, then detach at
         * `origin/main` and write a plan dir — the exact shape that,
         * before the fix, degraded the refspec to `:` and pushed `main`.
         * @param {{repoPath: string}} repo - the fixture repo.
         * @returns {Promise<string>} the created plan dir's path.
         */
        const seedIncident = async ({ repoPath }) => {
          await configureIdentity(repoPath);
          await writeFile(path.join(repoPath, 'LOCAL_ONLY.md'), 'unpushed\n');
          await git(['add', 'LOCAL_ONLY.md'], repoPath);
          await git(['commit', '--quiet', '-m', 'local-only commit'], repoPath);
          await detachHead(repoPath, 'origin/main');

          return createPlanDir(repoPath);
        };
        const commitCount = async ({ repoPath }) => (await git(['rev-list', '--all', '--count'], repoPath)).stdout;

        try {
          const [shellPlanDir, nativePlanDir] = await Promise.all([seedIncident(shellRepo), seedIncident(nativeRepo)]);
          const [shellBefore, nativeBefore] = await Promise.all([
            snapshotRepoState(shellRepo), snapshotRepoState(nativeRepo)
          ]);
          const [shellCount, nativeCount] = await Promise.all([commitCount(shellRepo), commitCount(nativeRepo)]);

          const shell = await runCommand(
            [SHELL_SCRIPT, shellRepo.repoPath, shellPlanDir, ID, MODEL_NAME, MODEL_EMAIL], shellRepo.repoPath
          );
          const native = await runCommand(
            [
              process.execPath, NATIVE_BIN, 'auto-plan-issue-commit-plan',
              nativeRepo.repoPath, nativePlanDir, ID, MODEL_NAME, MODEL_EMAIL
            ],
            nativeRepo.repoPath
          );

          expectDetachedHeadRefusal({ shell, native });
          // remoteRefs covers the remote's refs/heads/main, localRefs the
          // local main; the commit count rules out any new commit.
          expect(await snapshotRepoState(shellRepo)).toEqual(shellBefore);
          expect(await snapshotRepoState(nativeRepo)).toEqual(nativeBefore);
          expect(await commitCount(shellRepo)).toEqual(shellCount);
          expect(await commitCount(nativeRepo)).toEqual(nativeCount);
          expect(shellBefore.remoteRefs).not.toContain(
            (await git(['rev-parse', 'main'], shellRepo.repoPath)).stdout.trim()
          );
        } finally {
          await Promise.all([shellRepo.cleanup(), nativeRepo.cleanup()]);
        }
      }
    );
  });

  describe('a missing required argument (hard failure)', () => {
    it('matches shell exit code, with no stdout on either side', async () => {
      const cwd = await createTempDir('arcanum-core-apicp-parity-');

      try {
        const args = ['some-plan-dir', ID, MODEL_NAME, ''];

        const shell = await runCommand([SHELL_SCRIPT, cwd, ...args], cwd);
        const native = await runCommand(
          [process.execPath, NATIVE_BIN, 'auto-plan-issue-commit-plan', cwd, ...args],
          cwd
        );

        expect(native.stdout).toEqual(shell.stdout);
        expect(native.code).toEqual(shell.code);
        expect(shell.code).not.toEqual(0);
        expect(shell.stdout).toEqual('');
      } finally {
        await removeTempDir(cwd);
      }
    });
  });
});
