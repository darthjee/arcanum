import {
  seedGithubLikeRepo,
  seedLocalCiConfigured,
  seedLocalCiTimeout,
  SHELL_SCRIPT
} from '../../support/factories/autoFixAllWaitCiParitySetup.js';
import {
  NEUTRAL_AND_SKIPPED,
  NOT_PASSED_SCENARIOS,
  scenarioEnv
} from '../../support/factories/autoFixAllWaitCiScenarios.js';
import { createFakeGhBin } from '../../support/utils/fakeGhBin.js';
import { createGitFixtureRepo } from '../../support/utils/gitFixtureRepo.js';
import { FAKE_FETCH_PRELOAD, NATIVE_BIN, runCommand } from '../../support/utils/runCommand.js';

// CI timing and configured no-CI behavior, separated from outcome accounting.
describe('auto-fix-all-wait-ci parity (shell vs. native) — pending and timeout', () => {
  async function runBothSides(env, seed = async () => {}) {
    const fakeGh = await createFakeGhBin();
    const shellRepo = await createGitFixtureRepo();
    const nativeRepo = await createGitFixtureRepo();

    try {
      for (const repo of [shellRepo, nativeRepo]) {
        await seedGithubLikeRepo(repo);
        await seed(repo);
      }

      const fullEnv = { ...process.env, PATH: `${fakeGh.binDir}:${process.env.PATH}`, ...env };
      const shell = await runCommand([SHELL_SCRIPT, shellRepo.repoPath], shellRepo.repoPath, fullEnv);
      const native = await runCommand(
        [process.execPath, '--import', FAKE_FETCH_PRELOAD, NATIVE_BIN, 'auto-fix-all-wait-ci', nativeRepo.repoPath],
        nativeRepo.repoPath,
        { ...fullEnv, ARCANUM_TEST_FAKE_FETCH: 'wait-ci' }
      );

      return { shell, native };
    } finally {
      await Promise.all([shellRepo.cleanup(), nativeRepo.cleanup(), fakeGh.cleanup()]);
    }
  }

  function expectBoth({ shell, native }, stdout) {
    expect(native.stdout).toEqual(shell.stdout);
    expect(native.code).toEqual(shell.code);
    expect(shell.code).toEqual(0);
    expect(shell.stdout).toEqual(stdout);
  }

  [NEUTRAL_AND_SKIPPED, ...NOT_PASSED_SCENARIOS].forEach((scenario) => {
    describe(scenario.title, () => {
      it(`matches shell exit code and ${JSON.stringify(scenario.expected)} stdout`, async () => {
        expectBoth(await runBothSides(scenarioEnv(scenario)), scenario.expected);
      });
    });
  });

  describe('a configured auto-fix-all.ci_timeout_minutes', () => {
    const startedAt = new Date(Date.now() - 11 * 60000).toISOString().replace(/\.\d+Z$/, 'Z');
    const scenario = { checkRuns: [{ name: 'e2e', status: 'in_progress', conclusion: null, started_at: startedAt }] };

    it('times out on both sides once the configured cap is exceeded', async () => {
      const results = await runBothSides(scenarioEnv(scenario), (repo) => seedLocalCiTimeout(repo, 10));

      expectBoth(results, 'timeout\ne2e\n');
    });

    it('stays pending on both sides under the default cap', async () => {
      expectBoth(await runBothSides(scenarioEnv(scenario)), 'pending\n');
    });
  });

  describe('a configured auto-fix-all.ci_configured of false (issue #1011)', () => {
    const scenario = { checkRuns: [] };

    it('reports "passed\\n" on both sides on the very first poll, with no check-runs registered', async () => {
      const results = await runBothSides(scenarioEnv(scenario), (repo) => seedLocalCiConfigured(repo, false));

      expectBoth(results, 'passed\n');
    });
  });
});
