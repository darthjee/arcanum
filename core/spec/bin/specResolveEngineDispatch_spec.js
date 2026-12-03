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

const SHIM_SCRIPT = path.join(REPO_ROOT, 'arcanum', '_lib', 'spec_resolve.sh');
const HUB = 'docs/agents/specs/my-topic/specs.md';
const POINTER = `**Spec hub:** [${HUB}](${HUB})`;

// Routing spec for the native-only spec-resolve command (issue #961), run
// end to end through the real arcanum/_lib/spec_resolve.sh shim and
// engine_dispatch's --native-only mode. There is no shell twin, so there
// is no parity spec: this spec proves the shim reaches core/bin/arcanum in
// every engine.mode, and that under engine.mode=docker, with its
// migration-status.json status `native`, it runs native on the host with
// the "not docker-ready" warning.
//
// The native path's `env -i` keeps only PATH and HOME, so GitHub is faked
// through PATH alone: a fake `gh` for the token, and a `node` stand-in
// (core/bin/arcanum's shebang) that runs the real node with the fake-fetch
// preload, its scenario baked into the script.
describe('spec-resolve native-only routing (via the real spec_resolve.sh shim)', () => {
  let repo;
  let homeDir;
  let nodeDir;
  let fakeGh;
  let env;

  /**
   * Write the `node` stand-in serving `body` as the body of issue 961.
   * @param {string} body - the issue body (single quotes are not allowed).
   */
  const serveIssue = async (body) => {
    const fakeNode = path.join(nodeDir, 'node');

    await writeFile(fakeNode, [
      '#!/usr/bin/env bash',
      'export ARCANUM_TEST_FAKE_FETCH=issue-body FAKE_FETCH_ISSUE_ID=961',
      `export FAKE_FETCH_ISSUE_BODY='${body}'`,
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
    homeDir = await createTempDir('arcanum-core-spec-resolve-home-');
    nodeDir = await createTempDir('arcanum-core-spec-resolve-node-');
    fakeGh = await createFakeGhBin();
    env = { PATH: [nodeDir, fakeGh.binDir, process.env.PATH].join(path.delimiter), HOME: homeDir };
    await serveIssue('## Context');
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

      it('prints STATE=none for an issue without a pointer', async () => {
        expect(await runShim(repo.repoPath, '961')).toEqual({ stdout: 'STATE=none\n', stderr: '', code: 0 });
      });

      it('exits 0 on not_ready, with the git evidence', async () => {
        await serveIssue(POINTER);

        expect(await runShim(repo.repoPath, '961')).toEqual({
          stdout: [
            'STATE=not_ready',
            `HUB=${HUB}`,
            'REASON=missing',
            `SOURCE_LINE=${POINTER}`,
            `MISSING_PART=${HUB}`,
            `MESSAGE=the issue declares a spec at \`${HUB}\` and it does not exist; spec generation has not run yet`,
            ''
          ].join('\n'),
          stderr: '',
          code: 0
        });
      });

      it('passes --json through', async () => {
        const result = await runShim(repo.repoPath, '961', '--json');

        expect(result.code).toEqual(0);
        expect(JSON.parse(result.stdout).state).toEqual('none');
      });

      it('exits 1 when the issue cannot be fetched', async () => {
        const result = await runShim(repo.repoPath, '962');

        expect(result.code).toEqual(1);
        expect(result.stdout).toEqual('');
        expect(result.stderr).toContain('arcanum: Error: could not fetch issue #962');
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
      expect(await runShim(repo.repoPath, '961')).toEqual({
        stdout: 'STATE=none\n', stderr: notDockerReadyWarning('spec-resolve'), code: 0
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
