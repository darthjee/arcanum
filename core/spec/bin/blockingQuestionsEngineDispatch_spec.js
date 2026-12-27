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

const SHIM_SCRIPT = path.join(REPO_ROOT, 'arcanum', '_lib', 'blocking_questions.sh');
const HUB = 'docs/agents/specs/my-topic/specs.md';
const POINTER = `**Spec hub:** [${HUB}](${HUB})`;
const SECTION = '## Blocking questions\n\n### Question 1: discuss\n\n> Which one?\n\nAnswer:';
const CURRENT = `${POINTER}\n\n## Context\n\n${SECTION}`;
const ENTRY = 'ENTRY={"number":1,"stage":"discuss","pr":null,"question":"Which one?","answer":"","answered":false}\n';

// Routing spec for the native-only blocking-questions commands (issue
// #1027), run end to end through the real arcanum/_lib/blocking_questions.sh
// shim. GitHub is faked like in issueBodyPushEngineDispatch_spec.js: a fake
// `gh` and a `node` stand-in that preloads the fake fetch, since the native
// path's `env -i` keeps only PATH and HOME.
describe('blocking-questions native-only routing (via the real blocking_questions.sh shim)', () => {
  let repo;
  let homeDir;
  let nodeDir;
  let workDir;
  let fakeGh;
  let env;

  const serveIssue = async ({ patchFail = false } = {}) => {
    const fakeNode = path.join(nodeDir, 'node');

    await writeFile(fakeNode, [
      '#!/usr/bin/env bash',
      'export ARCANUM_TEST_FAKE_FETCH=issue-body-push FAKE_FETCH_ISSUE_ID=1027',
      `export FAKE_FETCH_PATCH_FILE='${path.join(workDir, 'patch.json')}'`,
      `export FAKE_FETCH_PATCH_FAIL='${patchFail ? 1 : 0}'`,
      `export FAKE_FETCH_ISSUE_BODY='${CURRENT}'`,
      `exec '${process.execPath}' --import '${FAKE_FETCH_PRELOAD}' "$@"`,
      ''
    ].join('\n'));
    await chmod(fakeNode, 0o755);
  };

  const jsonFile = async (content) => {
    const file = path.join(workDir, 'input.json');

    await writeFile(file, JSON.stringify(content));

    return file;
  };

  const patched = async () => JSON.parse(await readFile(path.join(workDir, 'patch.json'), 'utf8'));
  const runShim = (...args) => runCommand([SHIM_SCRIPT, ...args], repo.repoPath, env);
  const write = async () => runShim(
    'write', repo.repoPath, '1027', await jsonFile([{ stage: 'discuss', question: 'Which one?' }])
  );

  beforeEach(async () => {
    repo = await createGitFixtureRepo();
    await seedGithubLikeRepo(repo);
    homeDir = await createTempDir('arcanum-core-blocking-questions-home-');
    nodeDir = await createTempDir('arcanum-core-blocking-questions-node-');
    workDir = await createTempDir('arcanum-core-blocking-questions-work-');
    fakeGh = await createFakeGhBin();
    env = { PATH: [nodeDir, fakeGh.binDir, process.env.PATH].join(path.delimiter), HOME: homeDir };
    await serveIssue();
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

      it('writes a single section, keeping the pointer', async () => {
        const result = await write();

        expect(result).toEqual(jasmine.objectContaining({ code: 0, stderr: '' }));
        expect(result.stdout).toBe('QUESTIONS=1\nPOINTER=unchanged\n');

        const { body, title } = await patched();

        expect(title).toBeUndefined();
        expect(body.startsWith(POINTER)).toBeTrue();
        expect(body.split('## Blocking questions').length).toBe(2);
      });

      it('reads without pushing', async () => {
        const result = await runShim('read', repo.repoPath, '1027');

        expect(result).toEqual(jasmine.objectContaining({ code: 0, stderr: '' }));
        expect(result.stdout).toBe(`QUESTIONS=1\n${ENTRY}`);
        await expectAsync(patched()).toBeRejected();
      });

      it('resumes with answers', async () => {
        const answers = await jsonFile([{ number: 1, answer: 'that' }]);
        const result = await runShim('resume', repo.repoPath, '1027', '--answers', answers);

        expect(result).toEqual(jasmine.objectContaining({ code: 0, stderr: '' }));
        expect(result.stdout).toBe('MOVED=1\nUNANSWERED=0\nPOINTER=unchanged\n');
        expect((await patched()).body).toContain('## Autonomous decisions');
      });

      it('prints the questions and exits 1 when the PATCH fails', async () => {
        await serveIssue({ patchFail: true });

        const result = await write();

        expect(result.code).toBe(1);
        expect(result.stdout).toBe(ENTRY);
        expect(result.stderr).toContain('arcanum: ');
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
      const result = await runShim('read', repo.repoPath, '1027');

      expect(result.code).toBe(0);
      expect(result.stderr).toBe(notDockerReadyWarning('blocking-questions-read'));
      expect(runCalls(await fakeDocker.readCalls())).toEqual([]);
    });
  });

  [[], ['write', '.', '1'], ['other', '.', '1']].forEach((args) => {
    it(`prints usage on stderr and exits 1 for [${args}]`, async () => {
      const result = await runShim(...args);

      expect(result.code).toBe(1);
      expect(result.stdout).toBe('');
      expect(result.stderr).toContain('Usage:');
    });
  });
});
