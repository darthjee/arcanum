import {
  HTTPS_NOT_ALLOWED, expectGhNeedsRun, nativeCommandFailed
} from '../../support/factories/engineDispatchDockerSetup.js';
import {
  NATIVE_TOKEN_FAILURE, SHIM_SCRIPT, preparePrState
} from '../../support/factories/autoFixAllGithubDispatchSetup.js';
import { itRoutesGhEngineDispatch } from '../../support/sharedExamples/ghEngineDispatchRouting.js';
import { itRoutesRemoteEngineDispatch } from '../../support/sharedExamples/remoteEngineDispatchRouting.js';
import { seedEngineMode } from '../../support/utils/engineMode.js';
import { SSH_REMOTE_FAILURE } from '../../support/utils/fakeSshBin.js';
import { runCommand } from '../../support/utils/runCommand.js';

const REPO_REF = 'darthjee/arcanum-github-fixture';

// Routing test for the real auto-fix-all/scripts/github.sh
// engine_dispatch router (issue #656) — unlike the sibling
// pr_number/pr_state/pr_merge/cleanup_branch/has_label/add_tag/
// remove_tag specs in this directory (which all bypass the shim, running
// github_shell.sh directly), this file exercises the real github.sh shim
// itself, proving it resolves each subcommand's own
// migration-status.json/COMMANDS key (`auto-fix-all-github-<subcommand>`)
// and routes accordingly — see
// docs/agents/plans/656-route-auto-fix-all-scripts-github-sh-through-engine-dispatch-native-counterparts-unreachable/plan.md.
//
// Once native mode routes through the shim, `env -i` strips this
// process's own ambient environment (only PATH, ARCANUM_REPO_PATH, and
// HOME survive — see github.sh's own header comment), and the shim
// invokes `core/bin/arcanum` as a plain argv call, with no `--import`
// flag to preload the fake-fetch monkey-patch. `pr-state` resolves a
// GitHub token via `GithubToken#get` (`gh auth token`) before any REST
// call on the native side, so a fake `gh` whose `auth token`
// unconditionally fails (baked in via
// `createFakeGhBin({ authTokenAlwaysFails: true })`, so it survives
// `env -i`) forces a native-only failure at that very first step, well
// before any real network call. The shell side's own `gh pr view` never
// consults `gh auth token` (our fake `gh` answers it unconditionally),
// so the SAME fake `gh` lets the shell side succeed. That
// success-vs-failure split proves which implementation actually ran.
//
// This file tests routing, not output parity.
//
// Docker batch 3 (issue #747): every subcommand but cleanup-branch also
// runs under engine.mode=docker (a passthrough fake `docker`, which runs
// core/bin/arcanum on the host with the same fake `gh` first on
// `PATH`), failing exactly like native, with the `docker run` carrying
// the `--needs=global-config,gitconfig,gh` mounts and env (GH_TOKEN by
// name only).
//
// Docker batch 4 (issue #748): cleanup-branch declares
// `--needs=global-config,gitconfig,remote`; its case runs in a
// `createRemoteNeedsWorld`, where the safe-branch release's `git fetch`
// fails offline, so every mode stops before deleting anything (issue
// #1007).
describe('auto-fix-all-github engine_dispatch routing (via the real github.sh shim)', () => {
  let repoPath;

  /**
   * The shell-vs-native split shared by every subcommand below: the
   * shell side succeeds against the fake `gh`, native and docker fail
   * at token resolution.
   * @param {string} command - the dispatched command.
   * @param {string[]} extraArgs - the args after `<repo_path>`.
   * @param {{stdout: string, code: number}} shellResult - the shell side's outcome.
   * @param {{stdout: string, stderr: string, code: number}} nativeResult - native's (and docker's).
   * @returns {object} the `shell`/`native`/`docker` callbacks.
   */
  function splitsOnToken(command, extraArgs, shellResult, nativeResult) {
    return {
      shell: (result) => {
        expect(result.code).toEqual(shellResult.code);
        expect(result.stdout).toEqual(shellResult.stdout);
      },
      native: (result) => {
        expect(result).toEqual(nativeResult);
      },
      docker: (result, calls, world) => {
        expect(result).toEqual(nativeResult);
        expectGhNeedsRun(calls, repoPath, [command, repoPath, ...extraArgs], world);
      }
    };
  }

  itRoutesGhEngineDispatch(
    'pr-state',
    SHIM_SCRIPT,
    async (repo, mode) => {
      repoPath = repo.repoPath;
      await seedEngineMode(repo, mode);

      return preparePrState(repo);
    },
    splitsOnToken(
      'auto-fix-all-github-pr-state', [],
      { stdout: 'STATE=MERGED\n', code: 0 },
      { stdout: '', stderr: `arcanum: Error: ${NATIVE_TOKEN_FAILURE}\n`, code: 1 }
    )
  );

  const GH_CASES = [
    {
      sub: 'pr-number',
      command: 'auto-fix-all-github-pr-number',
      args: [],
      env: { FAKE_GH_PR_NUMBER: '42' },
      shell: { stdout: '42\n', code: 0 },
      native: { stdout: '', stderr: `arcanum: Error: ${NATIVE_TOKEN_FAILURE}\n`, code: 1 }
    },
    {
      sub: 'pr-merge',
      command: 'auto-fix-all-github-pr-merge',
      args: [],
      env: { FAKE_GH_PR_NUMBER: '42' },
      shell: { stdout: 'https://github.com/example/repo/pull/42\n', code: 0 },
      native: { stdout: '', stderr: `arcanum: Error: ${NATIVE_TOKEN_FAILURE}\n`, code: 1 }
    },
    {
      sub: 'has-label',
      command: 'auto-fix-all-github-has-label',
      args: ['5', 'Epic'],
      env: { FAKE_GH_ISSUE_LABELS: 'Epic' },
      shell: { stdout: '', code: 0 },
      native: { stdout: '', stderr: '', code: 2 }
    },
    {
      sub: 'has-shipit-label',
      command: 'auto-fix-all-github-has-label',
      args: ['5'],
      dockerArgs: ['5', 'shipit'],
      env: { FAKE_GH_ISSUE_LABELS: 'shipit' },
      shell: { stdout: '', code: 0 },
      native: { stdout: '', stderr: '', code: 2 }
    },
    {
      sub: 'add-tag',
      command: 'auto-fix-all-github-add-tag',
      args: ['5', 'enqueued'],
      env: {},
      shell: { stdout: `Added tag 'enqueued' to issue #5 on ${REPO_REF}\n`, code: 0 },
      native: { stdout: '', stderr: `arcanum: Error: could not fetch issue #5 from ${REPO_REF}\n`, code: 1 }
    },
    {
      sub: 'remove-tag',
      command: 'auto-fix-all-github-remove-tag',
      args: ['5', 'created'],
      env: {},
      shell: { stdout: 'Tag \'created\' not present on issue #5 — nothing to do.\n', code: 0 },
      native: { stdout: '', stderr: `arcanum: Error: could not fetch issue #5 from ${REPO_REF}\n`, code: 1 }
    }
  ];

  GH_CASES.forEach(({ sub, command, args, dockerArgs = args, env, shell, native }) => {
    itRoutesGhEngineDispatch(
      sub,
      SHIM_SCRIPT,
      async (repo, mode) => {
        repoPath = repo.repoPath;
        await seedEngineMode(repo, mode);

        const prepared = await preparePrState(repo, env);

        return { ...prepared, args: [sub, repo.repoPath, ...args] };
      },
      splitsOnToken(command, dockerArgs, shell, native)
    );
  });

  /**
   * Asserts cleanup-branch stopped at its safe-branch release (`git
   * fetch -p` cannot reach the remote), keeping the local `issue-7`
   * branch.
   * @param {{code: number, stderr: string}} expected - the failure.
   * @returns {(result: object, ctx: {repoPath: string}) => Promise<void>} the assertion.
   */
  const expectReleaseFailed = ({ code, stderr }) => async (result, { repoPath: keptRepo }) => {
    const branches = (await runCommand(['git', '-C', keptRepo, 'branch', '--list', 'issue-7'], keptRepo)).stdout;

    expect(result).toEqual({ stdout: '', stderr, code });
    expect(branches).toEqual('  issue-7\n');
  };

  /**
   * @param {string} stderr - `git fetch`'s own stderr.
   * @returns {{code: number, stderr: string}} core/bin/arcanum's failure.
   */
  const nativeFetchFailure = (stderr) => ({ code: 1, stderr: nativeCommandFailed('git fetch -p', stderr) });

  itRoutesRemoteEngineDispatch('cleanup-branch', SHIM_SCRIPT, {
    command: 'auto-fix-all-github-cleanup-branch',
    needs: ['global-config', 'gitconfig', 'remote'],
    reachesRemote: true,
    dockerArgs: (args) => args.slice(1),
    prepare: async (repo) => {
      await runCommand(['git', '-C', repo.repoPath, 'branch', 'issue-7'], repo.repoPath);

      return { args: ['cleanup-branch', repo.repoPath, '7'] };
    },
    shell: expectReleaseFailed({ code: 128, stderr: SSH_REMOTE_FAILURE }),
    native: expectReleaseFailed(nativeFetchFailure(SSH_REMOTE_FAILURE)),
    docker: expectReleaseFailed(nativeFetchFailure(SSH_REMOTE_FAILURE)),
    https: expectReleaseFailed(nativeFetchFailure(HTTPS_NOT_ALLOWED))
  });
});
