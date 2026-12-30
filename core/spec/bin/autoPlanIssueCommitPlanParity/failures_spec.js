import { writeFile } from 'node:fs/promises';
import path from 'node:path';
import {
  commitParitySetup, createPlanDir, git, ID, MODEL_EMAIL, MODEL_NAME
} from '../../support/factories/commitParitySetup.js';
import {
  itFailsOnMissingArgumentIdentically, itRefusesDetachedHeadIdentically
} from '../../support/sharedExamples/commitParitySharedExamples.js';
import { detachHead, expectDetachedHeadRefusal, snapshotRepoState } from '../../support/utils/detachedHead.js';
import { expectParity, REPO_ROOT } from '../../support/utils/runCommand.js';

// Hard failure parity for the "auto-plan-issue-commit-plan" migrated entrypoint —
// see `support/factories/commitParitySetup.js`.

const SHELL_SCRIPT = path.join(REPO_ROOT, 'auto-plan-issue', 'scripts', 'commit_plan_shell.sh');
const COMMAND = 'auto-plan-issue-commit-plan';
const TITLE = 'auto-plan-issue-commit-plan parity (shell vs. native)';

/**
 * @param {string} seeded - the seeded path to commit.
 * @returns {string[]} the arguments after `<repo_path>`.
 */
const args = (seeded) => [seeded, ID, MODEL_NAME, MODEL_EMAIL];

/**
 * Commit once on local `main` without pushing, then detach at
 * `origin/main` and write a plan dir — the exact shape that, before the
 * fix, degraded the refspec to `:` and pushed `main`.
 * @param {string} repoPath - the fixture repo's local checkout path.
 * @returns {Promise<string>} the created plan dir's path.
 */
async function seedIncident(repoPath) {
  await writeFile(path.join(repoPath, 'LOCAL_ONLY.md'), 'unpushed\n');
  await git(['add', 'LOCAL_ONLY.md'], repoPath);
  await git(['commit', '--quiet', '-m', 'local-only commit'], repoPath);
  await detachHead(repoPath, 'origin/main');

  return createPlanDir(repoPath);
}

/**
 * @param {{repoPath: string}} repo - the fixture repo.
 * @returns {Promise<string>} the number of commits on every ref.
 */
const commitCount = async ({ repoPath }) => git(['rev-list', '--all', '--count'], repoPath);

/**
 * The incident case, specific to commit-plan.
 * @param {{runBoth: Function, withRepoPair: Function}} setup - see `commitParitySetup`.
 * @returns {void}
 */
function itNeverPushesLocalMain({ runBoth, withRepoPair }) {
  it(
    'never pushes a local main that is ahead of origin/main when detached at origin/main (the incident)',
    async () => {
      await withRepoPair(seedIncident, async ({ shellRepo, nativeRepo, shellSeed, nativeSeed }) => {
        const [shellBefore, nativeBefore] = await Promise.all([
          snapshotRepoState(shellRepo), snapshotRepoState(nativeRepo)
        ]);
        const [shellCount, nativeCount] = await Promise.all([commitCount(shellRepo), commitCount(nativeRepo)]);

        const { shell, native } = await runBoth(
          shellRepo.repoPath, nativeRepo.repoPath, args(shellSeed), args(nativeSeed)
        );

        expectDetachedHeadRefusal({ shell, native });
        // remoteRefs covers the remote's refs/heads/main, localRefs the
        // local main; the commit count rules out any new commit.
        expect(await snapshotRepoState(shellRepo)).toEqual(shellBefore);
        expect(await snapshotRepoState(nativeRepo)).toEqual(nativeBefore);
        expect(await commitCount(shellRepo)).toEqual(shellCount);
        expect(await commitCount(nativeRepo)).toEqual(nativeCount);
        expect(shellBefore.remoteRefs).not.toContain(
          (await git(['rev-parse', 'main'], shellRepo.repoPath)).trim()
        );
      });
    }
  );
}

describe(`${TITLE} plan_dir does not exist on disk (hard failure)`, () => {
  const { runBoth, withRepoPair } = commitParitySetup({ shellScript: SHELL_SCRIPT, command: COMMAND });
  const missing = async (repoPath) => path.join(repoPath, 'docs', 'agents', 'plans', 'does-not-exist');

  it('matches shell exit code and stderr-driven stdout emptiness', async () => {
    await withRepoPair(missing, async ({ shellRepo, nativeRepo, shellSeed, nativeSeed }) => {
      const { shell, native } = await runBoth(
        shellRepo.repoPath, nativeRepo.repoPath, args(shellSeed), args(nativeSeed)
      );

      expectParity(shell, native);
      expect(shell.code).not.toEqual(0);
      expect(shell.stdout).toEqual('');
    });
  });
});

describe(`${TITLE} bad Spec: line after a good one (hard failure)`, () => {
  const { runBoth, withRepoPair } = commitParitySetup({ shellScript: SHELL_SCRIPT, command: COMMAND });
  const good = 'Spec: [Topic](docs/agents/specs/topic/specs.md)\n';
  const bad = 'Spec: [Topic](../../specs/topic/specs.md)\n';

  [
    ['in another file of a split plan', { 'plan.md': good, 'node.md': bad }],
    ['further down the same file', { 'plan.md': `${good}\n${bad}` }]
  ].forEach(([title, files]) => {
    it(`matches shell and stages nothing, ${title}`, async () => {
      const seed = async (repoPath) => {
        const planDir = await createPlanDir(repoPath);

        await Promise.all(Object.entries(files).map(([name, text]) => writeFile(path.join(planDir, name), text)));

        return planDir;
      };

      await withRepoPair(seed, async ({ shellRepo, nativeRepo, shellSeed, nativeSeed }) => {
        const { shell, native } = await runBoth(
          shellRepo.repoPath, nativeRepo.repoPath, args(shellSeed), args(nativeSeed)
        );

        expectParity(shell, native);
        expect(shell.code).not.toEqual(0);
        expect(native.stderr).toContain('offending declaration: ../../specs/topic/specs.md');
        expect(await git(['diff', '--cached', '--name-only'], shellRepo.repoPath)).toEqual('');
        expect(await git(['diff', '--cached', '--name-only'], nativeRepo.repoPath)).toEqual('');
      });
    });
  });
});

itRefusesDetachedHeadIdentically({
  title: TITLE,
  shellScript: SHELL_SCRIPT,
  command: COMMAND,
  seed: createPlanDir,
  args,
  extraCases: ({ runBoth, withRepoPair }) => itNeverPushesLocalMain({ runBoth, withRepoPair })
});

itFailsOnMissingArgumentIdentically({
  title: TITLE,
  shellScript: SHELL_SCRIPT,
  command: COMMAND,
  args: ['some-plan-dir', ID, MODEL_NAME, ''],
  tempPrefix: 'arcanum-core-apicp-parity-'
});
