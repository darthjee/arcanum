import { chmod, mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { notDockerReadyWarning, runCalls } from '../support/factories/engineDispatchDockerSetup.js';
import { seedGithubLikeRepo } from '../support/factories/githubParitySetup.js';
import { seedEngineMode } from '../support/utils/engineMode.js';
import { createFakeDockerBin } from '../support/utils/fakeDockerBin.js';
import { createFakeGhBin } from '../support/utils/fakeGhBin.js';
import { createGitFixtureRepo } from '../support/utils/gitFixtureRepo.js';
import { FAKE_FETCH_PRELOAD, REPO_ROOT, runCommand } from '../support/utils/runCommand.js';
import { createTempDir, removeTempDir } from '../support/utils/tempDir.js';

const SHIM_SCRIPT = path.join(REPO_ROOT, 'arcanum', '_lib', 'spec_preflight.sh');
const DRIFT_SCRIPT = path.join(REPO_ROOT, 'arcanum', '_lib', 'spec_drift.sh');
const TOPIC = 'docs/agents/specs/my-topic';
const HUB = `${TOPIC}/specs.md`;
const PART = `${TOPIC}/a.md`;
const POINTER = `**Spec hub:** [${HUB}](${HUB})`;
const PLAN_DIR = 'docs/agents/plans/994-topic';

// Routing spec for the native-only spec-preflight command (issue #994), run
// end to end through the real arcanum/_lib/spec_preflight.sh shim and
// engine_dispatch's --native-only mode. There is no shell twin, so there is
// no parity spec: this spec proves the shim reaches core/bin/arcanum in
// every engine.mode, and that under engine.mode=docker, with its
// migration-status.json status `native`, it runs native on the host with the
// "not docker-ready" warning.
//
// The native path's `env -i` keeps only PATH and HOME, so GitHub is faked
// through PATH alone: a fake `gh` for the token, and a `node` stand-in
// (core/bin/arcanum's shebang) that runs the real node with the fake-fetch
// preload, its scenario baked into the script.
describe('spec-preflight native-only routing (via the real spec_preflight.sh shim)', () => {
  let repo;
  let homeDir;
  let nodeDir;
  let fakeGh;
  let env;

  /**
   * Write the `node` stand-in serving `body` as the body of issue 994.
   * @param {string} body - the issue body (single quotes are not allowed).
   */
  const serveIssue = async (body) => {
    const fakeNode = path.join(nodeDir, 'node');

    await writeFile(fakeNode, [
      '#!/usr/bin/env bash',
      'export ARCANUM_TEST_FAKE_FETCH=issue-body FAKE_FETCH_ISSUE_ID=994',
      `export FAKE_FETCH_ISSUE_BODY='${body}'`,
      `exec '${process.execPath}' --import '${FAKE_FETCH_PRELOAD}' "$@"`,
      ''
    ].join('\n'));
    await chmod(fakeNode, 0o755);
  };

  /**
   * Write a file under the fixture repo.
   * @param {string} file - the repo-relative path.
   * @param {string} content - the content.
   */
  const write = async (file, content) => {
    await mkdir(path.dirname(path.join(repo.repoPath, file)), { recursive: true });
    await writeFile(path.join(repo.repoPath, file), content);
  };

  /**
   * @param {...string} args - the shim's arguments.
   * @returns {Promise<{stdout: string, stderr: string, code: number}>} the result.
   */
  const runShim = (...args) => runCommand([SHIM_SCRIPT, ...args], repo.repoPath, env);

  /**
   * Seed a plan stamped with the current revision of the seeded hub.
   */
  const stampPlan = async () => {
    const { stdout } = await runCommand([DRIFT_SCRIPT, repo.repoPath, '--stamp', HUB], repo.repoPath, env);
    const revision = stdout.split('\n')[0].replace('REVISION=', '');

    await write(`${PLAN_DIR}/plan.md`, `# Plan\n\nSpec: [My topic](${HUB})\nSpec revision: \`${revision}\`\n`);
  };

  beforeEach(async () => {
    repo = await createGitFixtureRepo();
    await seedGithubLikeRepo(repo);
    homeDir = await createTempDir('arcanum-core-spec-preflight-home-');
    nodeDir = await createTempDir('arcanum-core-spec-preflight-node-');
    fakeGh = await createFakeGhBin();
    env = { PATH: [nodeDir, fakeGh.binDir, process.env.PATH].join(path.delimiter), HOME: homeDir };
    await write(HUB, '# Spec\n\n## Parts\n\n- [a](a.md)\n');
    await write(PART, '# a\n');
    await write(`${PLAN_DIR}/plan.md`, '# Plan\n');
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

      it('prints an ok verdict when the spec is unchanged since planning', async () => {
        await serveIssue(POINTER);
        await stampPlan();

        expect(await runShim(repo.repoPath, '994', PLAN_DIR)).toEqual({
          stdout: `PREFLIGHT=ok\nSUMMARY=\nHUB=${HUB}\nPART=${PART}\n`, stderr: '', code: 0
        });
      });

      it('prints a fail verdict, exit 0, when the spec changed since planning', async () => {
        await serveIssue(POINTER);
        await stampPlan();
        await write(PART, '# a\n\nchanged\n');

        expect(await runShim(repo.repoPath, '994', PLAN_DIR)).toEqual({
          stdout: `PREFLIGHT=fail\nSUMMARY=spec changed since planning: ${HUB}; run /plan-issue 994 to re-plan or re-stamp\n`,
          stderr: '',
          code: 0
        });
      });

      it('prints a fail verdict when the issue declares a spec that does not exist', async () => {
        const gone = 'docs/agents/specs/gone-topic/specs.md';

        await serveIssue(`**Spec hub:** [${gone}](${gone})`);

        const result = await runShim(repo.repoPath, '994', PLAN_DIR);

        expect(result.code).toEqual(0);
        expect(result.stdout).toMatch(/^PREFLIGHT=fail\nSUMMARY=spec not ready: missing at /);
      });

      it('exits 1 for a plan directory without plan.md', async () => {
        const result = await runShim(repo.repoPath, '994', 'docs/agents/plans/nope');

        expect(result.code).toEqual(1);
        expect(result.stdout).toEqual('');
        expect(result.stderr).toContain('arcanum: ');
      });

      it('exits 1 when the issue cannot be fetched', async () => {
        const result = await runShim(repo.repoPath, '995', PLAN_DIR);

        expect(result.code).toEqual(1);
        expect(result.stdout).toEqual('');
        expect(result.stderr).toContain('arcanum: Error: could not fetch issue #995');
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
      expect(await runShim(repo.repoPath, '994', PLAN_DIR)).toEqual({
        stdout: 'PREFLIGHT=ok\nSUMMARY=\nHUB=\n', stderr: notDockerReadyWarning('spec-preflight'), code: 0
      });
      expect(runCalls(await fakeDocker.readCalls())).toEqual([]);
    });
  });

  [[], ['.'], ['.', '994']].forEach((args) => {
    it(`prints usage on stderr and exits 1 with ${args.length} argument(s)`, async () => {
      const result = await runShim(...args);

      expect(result.code).toEqual(1);
      expect(result.stdout).toEqual('');
      expect(result.stderr).toContain('Usage:');
    });
  });
});
