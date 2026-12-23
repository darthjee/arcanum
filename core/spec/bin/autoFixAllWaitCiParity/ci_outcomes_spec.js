import {
  seedGithubLikeRepo,
  seedIgnoredCheckPatterns,
  seedLocalCiConfigured,
  seedLocalCiTimeout,
  seedLocalIgnoredCheckPatterns,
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

// Parity test for the "auto-fix-all-wait-ci" migrated entrypoint (issue
// #262) — see docs/agents/architecture/script-engine.md's
// "output/exit-code contract" and
// docs/agents/plans/262-migrate-auto-fix-all-wait-ci-entrypoint-to-native-node-js/node.md.
// Runs auto-fix-all/scripts/wait_ci_shell.sh (invoked directly, NOT
// through the auto-fix-all/scripts/wait_ci.sh engine_dispatch shim — so
// this test isn't circular, same convention as every other sibling
// parity spec) and `core/bin/arcanum auto-fix-all-wait-ci` against
// equivalent inputs, asserting byte-identical stdout and exit code.
//
// This file covers the CI-outcome accounting scenarios — a passing PR,
// a failing PR, a PR with an ignored-pattern check-run alongside a real
// one, and the stuck/pending/timeout outcomes (issue #950). See preconditions_spec.js for the precondition/validation
// failure scenarios, and engine_dispatch_spec.js for the real
// wait_ci.sh shim routing tests.
describe('auto-fix-all-wait-ci parity (shell vs. native) — ci outcomes', () => {
  describe('a passing PR', () => {
    it('matches shell exit code and "passed\\n" stdout', async () => {
      const fakeGh = await createFakeGhBin();
      const shellRepo = await createGitFixtureRepo();
      const nativeRepo = await createGitFixtureRepo();

      try {
        await Promise.all([seedGithubLikeRepo(shellRepo), seedGithubLikeRepo(nativeRepo)]);

        const checkRuns = JSON.stringify([{ name: 'build', status: 'completed', conclusion: 'success' }]);
        const env = {
          ...process.env,
          PATH: `${fakeGh.binDir}:${process.env.PATH}`,
          FAKE_GH_PR_NUMBER: '42',
          FAKE_GH_HEAD_SHA: 'sha-passing',
          FAKE_GH_CHECK_RUNS_JSON: checkRuns
        };

        const shell = await runCommand([SHELL_SCRIPT, shellRepo.repoPath], shellRepo.repoPath, env);
        const native = await runCommand(
          [
            process.execPath, '--import', FAKE_FETCH_PRELOAD,
            NATIVE_BIN, 'auto-fix-all-wait-ci', nativeRepo.repoPath
          ],
          nativeRepo.repoPath,
          {
            ...env,
            ARCANUM_TEST_FAKE_FETCH: 'wait-ci',
            FAKE_FETCH_PR_NUMBER: '42',
            FAKE_FETCH_HEAD_SHA: 'sha-passing',
            FAKE_FETCH_CHECK_RUNS_JSON: checkRuns
          }
        );

        expect(native.stdout).toEqual(shell.stdout);
        expect(native.code).toEqual(shell.code);
        expect(shell.code).toEqual(0);
        expect(shell.stdout).toEqual('passed\n');
      } finally {
        await Promise.all([shellRepo.cleanup(), nativeRepo.cleanup(), fakeGh.cleanup()]);
      }
    });
  });

  describe('a failing PR', () => {
    it('matches shell exit code and "failed\\n" + failed check-run names stdout', async () => {
      const fakeGh = await createFakeGhBin();
      const shellRepo = await createGitFixtureRepo();
      const nativeRepo = await createGitFixtureRepo();

      try {
        await Promise.all([seedGithubLikeRepo(shellRepo), seedGithubLikeRepo(nativeRepo)]);

        const checkRuns = JSON.stringify([
          { name: 'build', status: 'completed', conclusion: 'failure' },
          { name: 'lint', status: 'completed', conclusion: 'success' },
          { name: 'e2e', status: 'completed', conclusion: 'cancelled' }
        ]);
        const env = {
          ...process.env,
          PATH: `${fakeGh.binDir}:${process.env.PATH}`,
          FAKE_GH_PR_NUMBER: '42',
          FAKE_GH_HEAD_SHA: 'sha-failing',
          FAKE_GH_CHECK_RUNS_JSON: checkRuns
        };

        const shell = await runCommand([SHELL_SCRIPT, shellRepo.repoPath], shellRepo.repoPath, env);
        const native = await runCommand(
          [
            process.execPath, '--import', FAKE_FETCH_PRELOAD,
            NATIVE_BIN, 'auto-fix-all-wait-ci', nativeRepo.repoPath
          ],
          nativeRepo.repoPath,
          {
            ...env,
            ARCANUM_TEST_FAKE_FETCH: 'wait-ci',
            FAKE_FETCH_PR_NUMBER: '42',
            FAKE_FETCH_HEAD_SHA: 'sha-failing',
            FAKE_FETCH_CHECK_RUNS_JSON: checkRuns
          }
        );

        expect(native.stdout).toEqual(shell.stdout);
        expect(native.code).toEqual(shell.code);
        expect(shell.code).toEqual(0);
        expect(shell.stdout).toEqual('failed\nbuild\ne2e\n');
      } finally {
        await Promise.all([shellRepo.cleanup(), nativeRepo.cleanup(), fakeGh.cleanup()]);
      }
    });
  });

  describe('a PR with an ignored-pattern check-run alongside a real one', () => {
    it('excludes the ignored check-run from the accounting on both sides, matching stdout/exit code', async () => {
      const fakeGh = await createFakeGhBin();
      const shellRepo = await createGitFixtureRepo();
      const nativeRepo = await createGitFixtureRepo();

      try {
        await Promise.all([
          seedGithubLikeRepo(shellRepo),
          seedGithubLikeRepo(nativeRepo),
          seedIgnoredCheckPatterns(shellRepo, ['codacy']),
          seedIgnoredCheckPatterns(nativeRepo, ['codacy'])
        ]);

        // Codacy's own "action_required" conclusion would, left
        // unfiltered, report "stuck". Only 'build' should count toward
        // passed/failed/total.
        const checkRuns = JSON.stringify([
          { name: 'Codacy Static Code Analysis', status: 'completed', conclusion: 'action_required' },
          { name: 'build', status: 'completed', conclusion: 'success' }
        ]);
        const env = {
          ...process.env,
          PATH: `${fakeGh.binDir}:${process.env.PATH}`,
          FAKE_GH_PR_NUMBER: '42',
          FAKE_GH_HEAD_SHA: 'sha-ignored',
          FAKE_GH_CHECK_RUNS_JSON: checkRuns
        };

        const shell = await runCommand([SHELL_SCRIPT, shellRepo.repoPath], shellRepo.repoPath, env);
        const native = await runCommand(
          [
            process.execPath, '--import', FAKE_FETCH_PRELOAD,
            NATIVE_BIN, 'auto-fix-all-wait-ci', nativeRepo.repoPath
          ],
          nativeRepo.repoPath,
          {
            ...env,
            ARCANUM_TEST_FAKE_FETCH: 'wait-ci',
            FAKE_FETCH_PR_NUMBER: '42',
            FAKE_FETCH_HEAD_SHA: 'sha-ignored',
            FAKE_FETCH_CHECK_RUNS_JSON: checkRuns
          }
        );

        expect(native.stdout).toEqual(shell.stdout);
        expect(native.code).toEqual(shell.code);
        expect(shell.code).toEqual(0);
        expect(shell.stdout).toEqual('passed\n');
      } finally {
        await Promise.all([shellRepo.cleanup(), nativeRepo.cleanup(), fakeGh.cleanup()]);
      }
    });
  });

  describe('ignored_check_patterns set in the local state file and in the repo config', () => {
    it('lets the local value override the repo one on both sides, matching stdout/exit code', async () => {
      const fakeGh = await createFakeGhBin();
      const shellRepo = await createGitFixtureRepo();
      const nativeRepo = await createGitFixtureRepo();

      try {
        await Promise.all([
          seedGithubLikeRepo(shellRepo),
          seedGithubLikeRepo(nativeRepo),
          seedIgnoredCheckPatterns(shellRepo, ['^build$']),
          seedIgnoredCheckPatterns(nativeRepo, ['^build$']),
          seedLocalIgnoredCheckPatterns(shellRepo, ['codacy']),
          seedLocalIgnoredCheckPatterns(nativeRepo, ['codacy'])
        ]);

        // The repo value alone would ignore 'build' and report Codacy's
        // failure; the local value overrides it, ignoring Codacy instead.

        const checkRuns = JSON.stringify([
          { name: 'Codacy Static Code Analysis', status: 'completed', conclusion: 'failure' },
          { name: 'build', status: 'completed', conclusion: 'success' }
        ]);
        const env = {
          ...process.env,
          PATH: `${fakeGh.binDir}:${process.env.PATH}`,
          FAKE_GH_PR_NUMBER: '42',
          FAKE_GH_HEAD_SHA: 'sha-local-ignored',
          FAKE_GH_CHECK_RUNS_JSON: checkRuns
        };

        const shell = await runCommand([SHELL_SCRIPT, shellRepo.repoPath], shellRepo.repoPath, env);
        const native = await runCommand(
          [
            process.execPath, '--import', FAKE_FETCH_PRELOAD,
            NATIVE_BIN, 'auto-fix-all-wait-ci', nativeRepo.repoPath
          ],
          nativeRepo.repoPath,
          {
            ...env,
            ARCANUM_TEST_FAKE_FETCH: 'wait-ci',
            FAKE_FETCH_PR_NUMBER: '42',
            FAKE_FETCH_HEAD_SHA: 'sha-local-ignored',
            FAKE_FETCH_CHECK_RUNS_JSON: checkRuns
          }
        );

        expect(native.stdout).toEqual(shell.stdout);
        expect(native.code).toEqual(shell.code);
        expect(shell.code).toEqual(0);
        expect(shell.stdout).toEqual('passed\n');
      } finally {
        await Promise.all([shellRepo.cleanup(), nativeRepo.cleanup(), fakeGh.cleanup()]);
      }
    });
  });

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
