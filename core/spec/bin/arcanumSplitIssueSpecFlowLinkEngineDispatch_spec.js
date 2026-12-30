import { mkdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import {
  SPEC_GH_TOKEN, createGhNeedsWorld, dockerUnavailableWarning, expectRunWith, runCalls
} from '../support/factories/engineDispatchDockerSetup.js';
import { seedGithubLikeRepo } from '../support/factories/githubParitySetup.js';
import { seedEngineMode } from '../support/utils/engineMode.js';
import { DOCKER_PRESETS, createFakeDockerBin } from '../support/utils/fakeDockerBin.js';
import { createFakeGhBin } from '../support/utils/fakeGhBin.js';
import { createGitFixtureRepo } from '../support/utils/gitFixtureRepo.js';
import { REPO_ROOT, runCommand } from '../support/utils/runCommand.js';
import { createTempDir, removeTempDir } from '../support/utils/tempDir.js';

const SHIM_SCRIPT = path.join(REPO_ROOT, 'arcanum-split-issue', 'scripts', 'spec_flow_link.sh');
const COMMAND = 'arcanum-split-issue-spec-flow-link';
const ISSUES_DIR = 'docs/agents/issues';
const MANIFEST_FILE = `${ISSUES_DIR}/7.split.json`;
const HUB = 'docs/agents/specs/my-topic/specs.md';
const PAIR = `${ISSUES_DIR}/7_01_generate.md:101`;
const PAIR_TWO = `${ISSUES_DIR}/7_02_enhance.md:102`;
const SKIPPED = 'FLOW=none\nSTATUS=skipped\n';

// Routing spec for the native-only arcanum-split-issue-spec-flow-link
// command (issue #960), run end to end through the real
// arcanum-split-issue/scripts/spec_flow_link.sh shim and engine_dispatch's
// --native-only mode. There is no shell twin, so there is no parity spec:
// this spec proves the shim reaches core/bin/arcanum in every non-docker
// engine.mode, and that under engine.mode=docker, with its
// migration-status.json status `docker` and `--needs=global-config,gh`, it
// reaches `docker run` (a passthrough fake `docker`) with the global config
// mounted read-only and `GH_TOKEN` forwarded by name only, and falls back to
// native on the host with the "Docker is unavailable" warning when the
// daemon is down.
//
// GitHub is faked by a fake `gh` on PATH whose `auth token` always fails, so
// no case can reach a REST call. The flow-none cases then prove the Flow C
// decision (no gh, no REST, manifest deleted) holds in every engine.mode.
// The Flow A and Flow B end-to-end cases run in-process, in
// core/spec/lib/commands/arcanum-split-issue/ArcanumSplitIssueSpecFlowLink/.
describe('arcanum-split-issue spec-flow-link native-only routing (via the real spec_flow_link.sh shim)', () => {
  let repo;
  let homeDir;
  let fakeGh;
  let env;

  /**
   * @param {...string} args - the shim's arguments.
   * @returns {Promise<{stdout: string, stderr: string, code: number}>} the result.
   */
  const runShim = (...args) => runCommand([SHIM_SCRIPT, ...args], repo.repoPath, env);

  /**
   * Seeds the split manifest.
   * @param {object} manifest - the manifest.
   * @returns {Promise<void>} resolves once written.
   */
  async function seed(manifest) {
    await mkdir(path.join(repo.repoPath, ISSUES_DIR), { recursive: true });
    await writeFile(path.join(repo.repoPath, MANIFEST_FILE), JSON.stringify(manifest));
  }

  /**
   * @returns {Promise<boolean>} whether the manifest still exists.
   */
  async function manifestExists() {
    return readFile(path.join(repo.repoPath, MANIFEST_FILE), 'utf8').then(() => true, () => false);
  }

  beforeEach(async () => {
    repo = await createGitFixtureRepo();
    await seedGithubLikeRepo(repo);
    homeDir = await createTempDir('arcanum-core-spec-flow-link-home-');
    fakeGh = await createFakeGhBin({ authTokenAlwaysFails: true });
    env = { PATH: `${fakeGh.binDir}${path.delimiter}${process.env.PATH}`, HOME: homeDir };
  });

  afterEach(async () => {
    await Promise.all([repo.cleanup(), removeTempDir(homeDir), fakeGh.cleanup()]);
  });

  [undefined, 'shell', 'native'].forEach((mode) => {
    describe(`with engine.mode ${mode === undefined ? 'unset' : mode}`, () => {
      beforeEach(async () => {
        if (mode !== undefined) {
          await seedEngineMode(repo, mode);
        }
      });

      it('skips Flow C (flow none) without any gh call, deleting the manifest', async () => {
        await seed({ flow: 'none', hub: null, types: {} });

        expect(await runShim(repo.repoPath, '7', PAIR)).toEqual({ stdout: SKIPPED, stderr: '', code: 0 });
        expect(await manifestExists()).toBeFalse();
      });

      it('skips when there is no manifest', async () => {
        expect(await runShim(repo.repoPath, '7', PAIR)).toEqual({ stdout: SKIPPED, stderr: '', code: 0 });
      });

      it('exits 1 with STATUS=failed for a draft with no recorded type, keeping the manifest', async () => {
        await seed({ flow: 'specs-first', hub: HUB, types: {} });

        expect(await runShim(repo.repoPath, '7', PAIR)).toEqual({
          stdout: 'STATUS=failed\nERROR=draft 7_01_generate.md has no type recorded\n', stderr: '', code: 1
        });
        expect(await manifestExists()).toBeTrue();
      });

      it('exits 1 with STATUS=failed when GitHub cannot be reached, keeping the manifest', async () => {
        await seed({
          flow: 'specs-first',
          hub: HUB,
          types: { '7_01_generate.md': 'generation', '7_02_enhance.md': 'enhancement' }
        });

        const result = await runShim(repo.repoPath, '7', PAIR, PAIR_TWO);

        expect(result.code).toEqual(1);
        expect(result.stdout).toMatch(/^STATUS=failed\nERROR=.+\n$/);
        expect(await manifestExists()).toBeTrue();
      });
    });
  });

  describe('with engine.mode docker', () => {
    let fakeDocker;
    let world;

    /**
     * Seeds `engine.mode=docker`, builds the gh-needs world and a fake
     * `docker`, and adds the world's env to the shim's. `GH_TOKEN` is
     * seeded, so no case here may reach a REST call.
     * @param {object} [options] - `createFakeDockerBin` options.
     * @returns {Promise<void>} resolves once set up.
     */
    async function useDocker(options = { mode: 'passthrough' }) {
      await seedEngineMode(repo, 'docker');
      world = await createGhNeedsWorld();
      fakeDocker = await createFakeDockerBin(options);
      env = { ...env, ...world.env, PATH: `${fakeDocker.binDir}${path.delimiter}${env.PATH}` };
    }

    /**
     * Asserts the single `docker run` carries `--needs=global-config,gh`:
     * the global config mounted read-only, `CLAUDE_CONFIG_DIR` and
     * `GH_TOKEN` forwarded by name, the token never in any argv, and
     * `after` following the image.
     * @param {object[]} calls - the fake docker's logged calls.
     * @param {string[]} after - the expected argv after the image.
     * @returns {void}
     */
    function expectLinkRun(calls, after) {
      expectRunWith(calls, repo.repoPath, after, {
        mounts: [world.mounts[0]], envNames: ['CLAUDE_CONFIG_DIR', 'ARCANUM_HOST_HOME', 'GH_TOKEN']
      });

      const [run] = runCalls(calls);

      expect(run.env.GH_TOKEN).toEqual(SPEC_GH_TOKEN);
      expect(run.env.CLAUDE_CONFIG_DIR).toEqual(world.configDir);
      calls.forEach(({ argv }) => {
        expect(argv.some((arg) => arg.includes(SPEC_GH_TOKEN))).withContext('token in docker argv').toBeFalse();
      });
    }

    afterEach(async () => {
      await fakeDocker.cleanup();
      await world.cleanup();
    });

    it('skips Flow C in docker, with the gh-needs mounts and GH_TOKEN by name only', async () => {
      await useDocker();
      await seed({ flow: 'none', hub: null, types: {} });

      expect(await runShim(repo.repoPath, '7', PAIR)).toEqual({ stdout: SKIPPED, stderr: '', code: 0 });
      expect(await manifestExists()).toBeFalse();
      expectLinkRun(await fakeDocker.readCalls(), [COMMAND, repo.repoPath, '7', PAIR]);
    });

    it('fails on an untyped draft in docker, keeping the manifest', async () => {
      await useDocker();
      await seed({ flow: 'specs-inline', hub: HUB, types: {} });

      expect(await runShim(repo.repoPath, '7', PAIR)).toEqual({
        stdout: 'STATUS=failed\nERROR=draft 7_01_generate.md has no type recorded\n', stderr: '', code: 1
      });
      expect(await manifestExists()).toBeTrue();
      expectLinkRun(await fakeDocker.readCalls(), [COMMAND, repo.repoPath, '7', PAIR]);
    });

    it('falls back to native on the host with the Docker-unavailable warning when the daemon is down', async () => {
      await useDocker({ inspect: DOCKER_PRESETS.daemonDown });
      await seed({ flow: 'none', hub: null, types: {} });

      expect(await runShim(repo.repoPath, '7', PAIR)).toEqual({
        stdout: SKIPPED,
        stderr: dockerUnavailableWarning('daemon not reachable', COMMAND),
        code: 0
      });
      expect(runCalls(await fakeDocker.readCalls())).toEqual([]);
    });
  });

  it('prints usage on stderr and exits 2 without a repo path', async () => {
    const result = await runShim();

    expect(result.code).toEqual(2);
    expect(result.stdout).toEqual('');
    expect(result.stderr).toContain('Usage:');
  });
});
