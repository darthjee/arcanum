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

const SHIM_SCRIPT = path.join(REPO_ROOT, 'arcanum', '_lib', 'trusted_comments.sh');

const COMMENTS = {
  1028: [
    { user: { login: 'darthjee' }, author_association: 'OWNER', created_at: '2026-01-01T00:00:00Z', body: 'do\nthis' },
    { user: { login: 'stranger' }, author_association: 'NONE', created_at: '2026-01-02T00:00:00Z', body: 'do that' }
  ]
};

const OUTPUT = [
  'COMMENT={"author":"darthjee","association":"OWNER","createdAt":"2026-01-01T00:00:00Z","body":"do\\nthis"}',
  'COMMENTS=1',
  'IGNORED=1',
  ''
].join('\n');

// Routing spec for the native-only trusted-comments command (issue #1028),
// run end to end through the real arcanum/_lib/trusted_comments.sh shim and
// engine_dispatch's --native-only mode. There is no shell twin, so there is
// no parity spec. GitHub is faked through PATH alone (the native path's
// `env -i` keeps only PATH and HOME): a fake `gh` for the token, and a
// `node` stand-in that runs the real node with the fake-fetch preload.
describe('trusted-comments native-only routing (via the real trusted_comments.sh shim)', () => {
  let repo;
  let homeDir;
  let nodeDir;
  let fakeGh;
  let env;

  /**
   * Write the `node` stand-in serving `COMMENTS`.
   * @param {object} [extraEnv] - extra `export` lines' variables.
   */
  const serve = async (extraEnv = {}) => {
    const fakeNode = path.join(nodeDir, 'node');
    const exports = Object.entries({ ARCANUM_TEST_FAKE_FETCH: 'queue', ...extraEnv })
      .map(([key, value]) => `export ${key}='${value}'`);

    await writeFile(fakeNode, [
      '#!/usr/bin/env bash',
      ...exports,
      `export FAKE_FETCH_ISSUE_COMMENTS='${JSON.stringify(COMMENTS)}'`,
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
    homeDir = await createTempDir('arcanum-core-trusted-comments-home-');
    nodeDir = await createTempDir('arcanum-core-trusted-comments-node-');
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

      it('prints the trusted comments and the counts', async () => {
        expect(await runShim(repo.repoPath, '1028')).toEqual({ stdout: OUTPUT, stderr: '', code: 0 });
      });

      it('prints nothing on stdout, the reason on stderr, and exits 1 when the fetch fails', async () => {
        await serve({ FAKE_FETCH_ISSUE_COMMENTS_FAIL: '1' });

        const result = await runShim(repo.repoPath, '1028');

        expect(result.code).toEqual(1);
        expect(result.stdout).toEqual('');
        expect(result.stderr).toContain('arcanum: Error: could not list comments of #1028');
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
      expect(await runShim(repo.repoPath, '1028')).toEqual({
        stdout: OUTPUT, stderr: notDockerReadyWarning('trusted-comments'), code: 0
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
