import { chmod, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { notDockerReadyWarning, runCalls } from '../support/factories/engineDispatchDockerSetup.js';
import { seedGithubLikeRepo } from '../support/factories/githubParitySetup.js';
import { seedEngineMode } from '../support/utils/engineMode.js';
import { createFakeDockerBin } from '../support/utils/fakeDockerBin.js';
import { createFakeGhBin } from '../support/utils/fakeGhBin.js';
import { createGitFixtureRepo } from '../support/utils/gitFixtureRepo.js';
import { FAKE_FETCH_PRELOAD, REPO_ROOT, runCommand } from '../support/utils/runCommand.js';
import { createTempDir, removeTempDir } from '../support/utils/tempDir.js';

const SHIM_SCRIPT = path.join(REPO_ROOT, 'arcanum', '_lib', 'issue_body_push.sh');
const HUB = 'docs/agents/specs/my-topic/specs.md';
const POINTER = `**Spec hub:** [${HUB}](${HUB})`;
const CURRENT = `# Title\n\n${POINTER}\n\n## Context`;
const OTHER_HUB = 'docs/agents/specs/other-topic/specs.md';

// Routing spec for the native-only issue-body-push command (issue #964),
// run end to end through the real arcanum/_lib/issue_body_push.sh shim and
// engine_dispatch's --native-only mode. There is no shell twin, so there is
// no parity spec: this spec proves the shim reaches core/bin/arcanum in
// every engine.mode, that the guard runs there (a dropped pointer comes
// back in the PATCHed body), and that under engine.mode=docker, with its
// migration-status.json status `native`, it runs native on the host with
// the "not docker-ready" warning.
//
// The native path's `env -i` keeps only PATH and HOME, so GitHub is faked
// through PATH alone: a fake `gh` for the token, and a `node` stand-in
// (core/bin/arcanum's shebang) that runs the real node with the fake-fetch
// preload, its scenario baked into the script. The fake fetch records the
// PATCH payload to a file, so the spec asserts what was pushed.
describe('issue-body-push native-only routing (via the real issue_body_push.sh shim)', () => {
  let repo;
  let homeDir;
  let nodeDir;
  let workDir;
  let fakeGh;
  let env;

  /**
   * Write the `node` stand-in serving `body` as the current body of issue 964.
   * @param {string} body - the current issue body (single quotes are not allowed).
   */
  const serveIssue = async (body) => {
    const fakeNode = path.join(nodeDir, 'node');

    await writeFile(fakeNode, [
      '#!/usr/bin/env bash',
      'export ARCANUM_TEST_FAKE_FETCH=issue-body-push FAKE_FETCH_ISSUE_ID=964',
      `export FAKE_FETCH_PATCH_FILE='${path.join(workDir, 'patch.json')}'`,
      `export FAKE_FETCH_ISSUE_BODY='${body}'`,
      `exec '${process.execPath}' --import '${FAKE_FETCH_PRELOAD}' "$@"`,
      ''
    ].join('\n'));
    await chmod(fakeNode, 0o755);
  };

  /**
   * Write the new body to a file.
   * @param {string} content - the new body.
   * @returns {Promise<string>} the file path.
   */
  const bodyFile = async (content) => {
    const file = path.join(workDir, 'body.md');

    await writeFile(file, content);

    return file;
  };

  /**
   * @returns {Promise<object>} the recorded PATCH payload.
   */
  const patched = async () => JSON.parse(await readFile(path.join(workDir, 'patch.json'), 'utf8'));

  /**
   * @param {...string} args - the shim's arguments.
   * @returns {Promise<{stdout: string, stderr: string, code: number}>} the result.
   */
  const runShim = (...args) => runCommand([SHIM_SCRIPT, ...args], repo.repoPath, env);

  beforeEach(async () => {
    repo = await createGitFixtureRepo();
    await seedGithubLikeRepo(repo);
    homeDir = await createTempDir('arcanum-core-issue-body-push-home-');
    nodeDir = await createTempDir('arcanum-core-issue-body-push-node-');
    workDir = await createTempDir('arcanum-core-issue-body-push-work-');
    fakeGh = await createFakeGhBin();
    env = { PATH: [nodeDir, fakeGh.binDir, process.env.PATH].join(path.delimiter), HOME: homeDir };
    await serveIssue(CURRENT);
  });

  afterEach(async () => {
    await Promise.all([
      repo.cleanup(), removeTempDir(homeDir), removeTempDir(nodeDir), removeTempDir(workDir), fakeGh.cleanup()
    ]);
  });

  [undefined, 'shell', 'native'].forEach((mode) => {
    describe(`with engine.mode ${mode === undefined ? 'unset' : mode}`, () => {
      beforeEach(async () => {
        if (mode !== undefined) {
          await seedEngineMode(repo, mode);
        }
      });

      it('re-inserts a dropped pointer into the PATCHed body', async () => {
        const result = await runShim(repo.repoPath, '964', await bodyFile('# New title\n\n## New context\n'));

        expect(result.code).toEqual(0);
        expect(result.stderr).toEqual('');
        expect(result.stdout).toContain('Updated issue #964 on ');
        expect(result.stdout).toContain('\nPOINTER=reinserted\nWARNING=');
        expect(await patched()).toEqual({ body: `# New title\n\n${POINTER}\n\n## New context` });
      });

      it('sends the title only with --title', async () => {
        const result = await runShim(
          repo.repoPath, '964', await bodyFile(CURRENT), '--title', 'New title'
        );

        expect(result.code).toEqual(0);
        expect(result.stdout).toContain('\nPOINTER=unchanged\n');
        expect(await patched()).toEqual({ title: 'New title', body: CURRENT });
      });

      it('refuses a changed pointer: exit 1, nothing PATCHed', async () => {
        const changed = `# Title\n\n**Spec hub:** [${OTHER_HUB}](${OTHER_HUB})\n`;
        const result = await runShim(repo.repoPath, '964', await bodyFile(changed));

        expect(result.code).toEqual(1);
        expect(result.stdout).toEqual('');
        expect(result.stderr).toContain('arcanum: refusing to push');
        await expectAsync(patched()).toBeRejected();
      });

      it('passes a changed pointer with --allow-pointer-change', async () => {
        const changed = `# Title\n\n**Spec hub:** [${OTHER_HUB}](${OTHER_HUB})\n`;
        const result = await runShim(repo.repoPath, '964', await bodyFile(changed), '--allow-pointer-change');

        expect(result.code).toEqual(0);
        expect(result.stdout).toContain('\nPOINTER=changed\n');
      });

      it('fails closed when the current body cannot be fetched', async () => {
        const result = await runShim(repo.repoPath, '965', await bodyFile('# Title'));

        expect(result.code).toEqual(1);
        expect(result.stdout).toEqual('');
        expect(result.stderr).toContain('arcanum: Error: could not fetch issue #965');
        await expectAsync(patched()).toBeRejected();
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
      const result = await runShim(repo.repoPath, '964', await bodyFile('# Title\n'));

      expect(result.code).toEqual(0);
      expect(result.stdout).toContain('\nPOINTER=reinserted\n');
      expect(result.stderr).toEqual(notDockerReadyWarning('issue-body-push'));
      expect(runCalls(await fakeDocker.readCalls())).toEqual([]);
    });
  });

  [[], ['.'], ['.', '964']].forEach((args) => {
    it(`prints usage on stderr and exits 1 with ${args.length} argument(s)`, async () => {
      const result = await runShim(...args);

      expect(result.code).toEqual(1);
      expect(result.stdout).toEqual('');
      expect(result.stderr).toContain('Usage:');
    });
  });
});
