import {
  NATIVE_TOKEN_FAILURE, SHIM_SCRIPT, preparePrState
} from '../../support/factories/autoFixAllGithubDispatchSetup.js';
import { seedGithubLikeRepo } from '../../support/factories/githubParitySetup.js';
import { seedEngineMode } from '../../support/utils/engineMode.js';
import { createFakeGhBin } from '../../support/utils/fakeGhBin.js';
import { createGitFixtureRepo } from '../../support/utils/gitFixtureRepo.js';
import { runCommand } from '../../support/utils/runCommand.js';
import { createTempDir, removeTempDir } from '../../support/utils/tempDir.js';

// Routing test for the real auto-fix-all/scripts/github.sh
// engine_dispatch router: the engine.mode default, the has-label aliases
// and the usage errors. The per-subcommand routing is in
// engine_dispatch_routing_spec.js.
//
// Jasmine rejects duplicate suite names, so these titles extend the one in
// engine_dispatch_routing_spec.js to keep the full spec names.

describe('auto-fix-all-github engine_dispatch routing (via the real github.sh shim) pr-state (engine.mode unset)', () => {
  it('defaults to the shell implementation when engine.mode is unset', async () => {
    const repo = await createGitFixtureRepo();
    // Neutralizes this machine's own ambient global
    // ~/.claude/arcanum-config.json (config_chain.sh's outermost
    // tier, consulted whenever the repo-local tier is silent) by
    // pointing CLAUDE_CONFIG_DIR at an empty directory, so this case
    // genuinely exercises config_chain_read's hardcoded "shell"
    // fallback rather than whatever engine.mode this developer's own
    // machine happens to have configured globally.
    const emptyConfigDir = await createTempDir('arcanum-core-afagh-dispatch-config-');
    let cleanup;

    try {
      const prepared = await preparePrState(repo, { CLAUDE_CONFIG_DIR: emptyConfigDir });

      cleanup = prepared.cleanup;

      const result = await runCommand([SHIM_SCRIPT, ...prepared.args], repo.repoPath, prepared.env);

      expect(result.code).toEqual(0);
      expect(result.stdout).toEqual('STATE=MERGED\n');
      expect(result.stderr).not.toContain(NATIVE_TOKEN_FAILURE);
    } finally {
      await Promise.all([repo.cleanup(), removeTempDir(emptyConfigDir), cleanup?.()]);
    }
  });
});

// `has-label` and its `has-shipit-label` alias (issue #692) share the
// single `auto-fix-all-github-has-label` key: in native mode both must
// reach `AutoFixAllGithub#hasLabel`, which fails at token resolution
// and (by contract, issue #715: labels could not be determined) exits 2
// silently — whereas the shell side, with the
// same fake `gh` labels, would exit 0. An empty stderr also rules out
// engine_dispatch's "no native implementation" error.
describe('auto-fix-all-github engine_dispatch routing (via the real github.sh shim) has-label / has-shipit-label (engine.mode=native)', () => {
  [
    { subcommand: 'has-label', args: ['5', 'Epic'] },
    { subcommand: 'has-shipit-label', args: ['5'] }
  ].forEach(({ subcommand, args }) => {
    it(`routes ${subcommand} to the native has-label command`, async () => {
      const repo = await createGitFixtureRepo();
      const fakeGh = await createFakeGhBin({ authTokenAlwaysFails: true });

      try {
        await seedGithubLikeRepo(repo);
        await seedEngineMode(repo, 'native');

        const result = await runCommand(
          [SHIM_SCRIPT, subcommand, repo.repoPath, ...args],
          repo.repoPath,
          { ...process.env, PATH: `${fakeGh.binDir}:${process.env.PATH}`, FAKE_GH_ISSUE_LABELS: 'Epic\nshipit' }
        );

        expect(result.code).toEqual(2);
        expect(result.stdout).toEqual('');
        expect(result.stderr).toEqual('');
      } finally {
        await Promise.all([repo.cleanup(), fakeGh.cleanup()]);
      }
    });
  });
});

describe('auto-fix-all-github engine_dispatch routing (via the real github.sh shim) unknown or missing subcommand', () => {
  ['shell', 'native'].forEach((mode) => {
    [
      { label: 'an unknown subcommand', args: (repoPath) => ['bogus', repoPath] },
      { label: 'no subcommand at all', args: () => [] }
    ].forEach(({ label, args }) => {
      it(`prints the usage to stderr and exits 1 for ${label} (engine.mode=${mode})`, async () => {
        const repo = await createGitFixtureRepo();

        try {
          await seedGithubLikeRepo(repo);
          await seedEngineMode(repo, mode);

          const result = await runCommand([SHIM_SCRIPT, ...args(repo.repoPath)], repo.repoPath);

          expect(result.code).toEqual(1);
          expect(result.stdout).toEqual('');
          // `$0` in the usage line proves the shim itself printed it,
          // not a fallthrough into github_shell.sh.
          expect(result.stderr).toContain(`Usage: ${SHIM_SCRIPT} <command> <repo_path> [args]`);
          expect(result.stderr).not.toContain('github_shell');
          expect(result.stderr).not.toContain('unknown command');
          expect(result.stderr).not.toContain('no native implementation');
        } finally {
          await repo.cleanup();
        }
      });
    });
  });
});
