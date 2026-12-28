import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import {
  commitParitySetup, createPlanDir, git, ID, lastCommitLogs, MODEL_EMAIL, MODEL_NAME, normalizeCommitHash
} from '../../support/factories/commitParitySetup.js';
import { REPO_ROOT } from '../../support/utils/runCommand.js';

// `--extra-path` parity for the "auto-plan-issue-commit-plan" migrated
// entrypoint — see `support/factories/commitParitySetup.js`.

const SHELL_SCRIPT = path.join(REPO_ROOT, 'auto-plan-issue', 'scripts', 'commit_plan_shell.sh');
const COMMAND = 'auto-plan-issue-commit-plan';
const SPEC_A = 'docs/agents/specs/my-spec/specs.md';
const SPEC_B = 'docs/agents/specs/my-spec/dialogue.md';

/**
 * Seed the plan dir and the two spec files an `--extra-path` invocation
 * may stage.
 * @param {string} repoPath - the fixture repo's local checkout path.
 * @returns {Promise<{planDir: string, head: string}>} the plan dir and
 *   the `HEAD` before the run.
 */
async function seedSpecs(repoPath) {
  const planDir = await createPlanDir(repoPath);

  await mkdir(path.join(repoPath, 'docs', 'agents', 'specs', 'my-spec'), { recursive: true });
  await writeFile(path.join(repoPath, SPEC_A), '# Spec\n');
  await writeFile(path.join(repoPath, SPEC_B), '# Dialogue\n');

  return { planDir, head: await git(['rev-parse', 'HEAD'], repoPath) };
}

/**
 * @param {string} repoPath - the fixture repo's local checkout path.
 * @returns {Promise<string>} the sorted file names of `HEAD`'s commit.
 */
const committedFiles = async (repoPath) => git(['show', '--name-only', '--format=', 'HEAD'], repoPath);

describe('auto-plan-issue-commit-plan parity (shell vs. native) --extra-path', () => {
  const { runBoth, withRepoPair } = commitParitySetup({ shellScript: SHELL_SCRIPT, command: COMMAND });

  /**
   * Run shell and native against equivalent fixture repos.
   * @param {string[]} extraArgs - the `--extra-path` arguments to append.
   * @param {Function} check - `({ shell, native, shellRepo, nativeRepo, shellHead, nativeHead })` assertions.
   * @returns {Promise<void>} resolves once the checks ran and the repos were cleaned.
   */
  const withBothSides = async (extraArgs, check) => {
    await withRepoPair(seedSpecs, async ({ shellRepo, nativeRepo, shellSeed, nativeSeed }) => {
      const argsFor = ({ planDir }) => [planDir, ID, MODEL_NAME, MODEL_EMAIL, ...extraArgs];
      const { shell, native } = await runBoth(
        shellRepo.repoPath, nativeRepo.repoPath, argsFor(shellSeed), argsFor(nativeSeed)
      );

      await check({ shell, native, shellRepo, nativeRepo, shellHead: shellSeed.head, nativeHead: nativeSeed.head });
    });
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

        const [[shellLog, nativeLog], shellFiles, nativeFiles] = await Promise.all([
          lastCommitLogs(shellRepo, nativeRepo),
          committedFiles(shellRepo.repoPath),
          committedFiles(nativeRepo.repoPath)
        ]);

        expect(nativeLog).toEqual(shellLog);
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
          expect(await git(['rev-parse', 'HEAD'], repo.repoPath)).toEqual(head);
          expect(await git(['diff', '--cached', '--name-only'], repo.repoPath)).toEqual('');
        }
      });
    });
  });
});
