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

const SHIM_SCRIPT = path.join(REPO_ROOT, 'arcanum-split-issue', 'scripts', 'spec_split_mode.sh');
const COMMAND = 'arcanum-split-issue-spec-split-mode';
const ISSUES_DIR = 'docs/agents/issues';
const MANIFEST_FILE = `${ISSUES_DIR}/7.split.json`;
const HUB = 'docs/agents/specs/my-topic/specs.md';
const GATE_REFUSAL = 'ERROR=gate needs a spec-driven split: run detect first\n';
const SPEC_DRIVEN_MANIFEST = { flow: 'none', mode: 'spec_driven', hub: HUB, types: {}, coverage: {}, edges: [] };

// Routing spec for the native-only arcanum-split-issue-spec-split-mode
// command (issue #967), run end to end through the real
// arcanum-split-issue/scripts/spec_split_mode.sh shim and engine_dispatch's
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
// no case can reach a REST call: the cases use only the paths that need none
// (`gate` without a spec-driven manifest, `set normal`, usage errors) plus
// `detect`, which then fails with STATUS=failed. The behaviour of each
// subcommand is covered in-process, in
// core/spec/lib/commands/arcanum-split-issue/ArcanumSplitIssueSpecSplitMode_spec.js.
describe('arcanum-split-issue spec-split-mode native-only routing (via the real spec_split_mode.sh shim)', () => {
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
    homeDir = await createTempDir('arcanum-core-spec-split-mode-home-');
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

      it('refuses gate without a spec-driven manifest, exit 2, without any gh call', async () => {
        expect(await runShim(repo.repoPath, '7', 'gate')).toEqual({ stdout: GATE_REFUSAL, stderr: '', code: 2 });
      });

      it('records set normal by deleting the manifest, without any gh call', async () => {
        await seed(SPEC_DRIVEN_MANIFEST);

        expect(await runShim(repo.repoPath, '7', 'set', 'normal')).toEqual({
          stdout: 'MODE=normal\n', stderr: '', code: 0
        });
        expect(await manifestExists()).toBeFalse();
      });

      it('exits 1 with STATUS=failed when detect cannot reach GitHub', async () => {
        const result = await runShim(repo.repoPath, '7', 'detect');

        expect(result.code).toEqual(1);
        expect(result.stdout).toMatch(/^STATUS=failed\nERROR=.+\n$/);
      });

      it('exits 2 on an unknown subcommand', async () => {
        const result = await runShim(repo.repoPath, '7', 'bogus');

        expect(result.code).toEqual(2);
        expect(result.stdout).toContain('ERROR=unknown subcommand');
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
    function expectRun(calls, after) {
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

    it('refuses gate in docker, with the gh-needs mounts and GH_TOKEN by name only', async () => {
      await useDocker();

      expect(await runShim(repo.repoPath, '7', 'gate')).toEqual({ stdout: GATE_REFUSAL, stderr: '', code: 2 });
      expectRun(await fakeDocker.readCalls(), [COMMAND, repo.repoPath, '7', 'gate']);
    });

    it('records set normal in docker', async () => {
      await useDocker();
      await seed(SPEC_DRIVEN_MANIFEST);

      expect(await runShim(repo.repoPath, '7', 'set', 'normal')).toEqual({
        stdout: 'MODE=normal\n', stderr: '', code: 0
      });
      expect(await manifestExists()).toBeFalse();
      expectRun(await fakeDocker.readCalls(), [COMMAND, repo.repoPath, '7', 'set', 'normal']);
    });

    it('falls back to native on the host with the Docker-unavailable warning when the daemon is down', async () => {
      await useDocker({ inspect: DOCKER_PRESETS.daemonDown });

      expect(await runShim(repo.repoPath, '7', 'gate')).toEqual({
        stdout: GATE_REFUSAL,
        stderr: dockerUnavailableWarning('daemon not reachable', COMMAND),
        code: 2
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
