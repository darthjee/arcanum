import { chmod, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { notDockerReadyWarning, runCalls } from '../support/factories/engineDispatchDockerSetup.js';
import { seedGithubLikeRepo } from '../support/factories/githubParitySetup.js';
import { seedEngineMode } from '../support/utils/engineMode.js';
import { createFakeDockerBin } from '../support/utils/fakeDockerBin.js';
import { createFakeGhBin } from '../support/utils/fakeGhBin.js';
import { createGitFixtureRepo } from '../support/utils/gitFixtureRepo.js';
import { FAKE_FETCH_PRELOAD, REPO_ROOT, runCommand } from '../support/utils/runCommand.js';
import { createTempDir, removeTempDir } from '../support/utils/tempDir.js';

const SHIM_SCRIPT = path.join(REPO_ROOT, 'arcanum', '_lib', 'issue_blockers.sh');

const BLOCKERS = {
  966: [
    { number: 961, state: 'closed', state_reason: 'completed', repository: { full_name: 'darthjee/arcanum-github-fixture' } },
    { number: 962, state: 'open', state_reason: null, repository: { full_name: 'darthjee/arcanum-github-fixture' } },
    { number: 7, state: 'closed', state_reason: 'not_planned', repository: { full_name: 'other/repo' } }
  ]
};

const OUTPUT = [
  'BLOCKER=961 STATE=closed REASON=completed SATISFIED=yes',
  'BLOCKER=962 STATE=open REASON= SATISFIED=no',
  'BLOCKER=other/repo#7 STATE=closed REASON=not_planned SATISFIED=no',
  'STATUS=ok',
  ''
].join('\n');

// Routing spec for the native-only issue-blockers command (issue #966), run
// end to end through the real arcanum/_lib/issue_blockers.sh shim and
// engine_dispatch's --native-only mode. There is no shell twin, so there is
// no parity spec: this spec proves the shim reaches core/bin/arcanum in
// every engine.mode, and that under engine.mode=docker, with its
// migration-status.json status `native`, it runs native on the host with
// the "not docker-ready" warning.
//
// The native path's `env -i` keeps only PATH and HOME, so GitHub is faked
// through PATH alone: a fake `gh` for the token, and a `node` stand-in
// (core/bin/arcanum's shebang) that runs the real node with the fake-fetch
// preload (`queue` mode), its scenario baked into the script.
describe('issue-blockers native-only routing (via the real issue_blockers.sh shim)', () => {
  let repo;
  let homeDir;
  let nodeDir;
  let fakeGh;
  let env;

  /**
   * Write the `node` stand-in serving `blockedBy` as the blocked_by payloads.
   * @param {object} [extraEnv] - extra `export` lines' variables.
   * @param {object} [blockedBy] - issue id to blockers.
   */
  const serve = async (extraEnv = {}, blockedBy = BLOCKERS) => {
    const fakeNode = path.join(nodeDir, 'node');
    const exports = Object.entries({ ARCANUM_TEST_FAKE_FETCH: 'queue', ...extraEnv })
      .map(([key, value]) => `export ${key}='${value}'`);

    await writeFile(fakeNode, [
      '#!/usr/bin/env bash',
      ...exports,
      `export FAKE_FETCH_BLOCKED_BY='${JSON.stringify(blockedBy)}'`,
      `exec '${process.execPath}' --import '${FAKE_FETCH_PRELOAD}' "$@"`,
      ''
    ].join('\n'));
    await chmod(fakeNode, 0o755);
  };

  /**
   * @param {...string} args - the shim's arguments.
   * @returns {Promise<{stdout: string, stderr: string, code: number}>} the result.
   */
  const runShim = (...args) => runCommand([SHIM_SCRIPT, ...args], repo.repoPath, env);

  beforeEach(async () => {
    repo = await createGitFixtureRepo();
    await seedGithubLikeRepo(repo);
    homeDir = await createTempDir('arcanum-core-issue-blockers-home-');
    nodeDir = await createTempDir('arcanum-core-issue-blockers-node-');
    fakeGh = await createFakeGhBin();
    env = { PATH: [nodeDir, fakeGh.binDir, process.env.PATH].join(path.delimiter), HOME: homeDir };
    await serve();
  });

  afterEach(async () => {
    await Promise.all([repo.cleanup(), removeTempDir(homeDir), removeTempDir(nodeDir), fakeGh.cleanup()]);
  });

  [undefined, 'shell', 'native'].forEach((mode) => {
    describe(`with engine.mode ${mode === undefined ? 'unset' : mode}`, () => {
      beforeEach(async () => {
        if (mode !== undefined) {
          await seedEngineMode(repo, mode);
        }
      });

      it('lists the blockers with their SATISFIED verdicts, then STATUS=ok', async () => {
        expect(await runShim(repo.repoPath, '966')).toEqual({ stdout: OUTPUT, stderr: '', code: 0 });
      });

      it('prints only STATUS=ok for an issue without blockers', async () => {
        expect(await runShim(repo.repoPath, '12')).toEqual({ stdout: 'STATUS=ok\n', stderr: '', code: 0 });
      });

      it('prints exactly STATUS=failed on stdout, the reason on stderr, and exits 1 when the fetch fails', async () => {
        await serve({ FAKE_FETCH_BLOCKED_BY_FAIL: '1' });

        const result = await runShim(repo.repoPath, '966');

        expect(result.code).toEqual(1);
        expect(result.stdout).toEqual('STATUS=failed\n');
        expect(result.stderr).toContain('could not fetch blockers of #966');
      });
    });
  });

  describe('with engine.mode docker', () => {
    let fakeDocker;

    beforeEach(async () => {
      fakeDocker = await createFakeDockerBin({ mode: 'passthrough' });
      env = { ...env, PATH: `${fakeDocker.binDir}${path.delimiter}${env.PATH}` };
      await seedEngineMode(repo, 'docker');
    });

    afterEach(async () => {
      await fakeDocker.cleanup();
    });

    it('runs native on the host with the not-docker-ready warning', async () => {
      expect(await runShim(repo.repoPath, '966')).toEqual({
        stdout: OUTPUT, stderr: notDockerReadyWarning('issue-blockers'), code: 0
      });
      expect(runCalls(await fakeDocker.readCalls())).toEqual([]);
    });
  });

  [[], ['.']].forEach((args) => {
    it(`prints usage on stderr and exits 1 with ${args.length} argument(s)`, async () => {
      const result = await runShim(...args);

      expect(result.code).toEqual(1);
      expect(result.stdout).toEqual('');
      expect(result.stderr).toContain('Usage:');
    });
  });
});
