import { mkdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import {
  dockerUnavailableWarning, expectRepoMountOnlyRun, runCalls
} from '../support/factories/engineDispatchDockerSetup.js';
import { seedEngineMode } from '../support/utils/engineMode.js';
import { DOCKER_PRESETS, createFakeDockerBin } from '../support/utils/fakeDockerBin.js';
import { createGitFixtureRepo } from '../support/utils/gitFixtureRepo.js';
import { REPO_ROOT, runCommand } from '../support/utils/runCommand.js';
import { createTempDir, removeTempDir } from '../support/utils/tempDir.js';

const SHIM_SCRIPT = path.join(REPO_ROOT, 'arcanum-split-issue', 'scripts', 'spec_flow_draft.sh');
const COMMAND = 'arcanum-split-issue-spec-flow-draft';
const ISSUES_DIR = 'docs/agents/issues';
const HUB = 'docs/agents/specs/my-topic/specs.md';
const POINTER = `**Spec hub:** [${HUB}](${HUB})`;
const DRAFT = `${ISSUES_DIR}/7_01_generate.md`;

// Routing spec for the native-only arcanum-split-issue-spec-flow-draft
// command (issue #960), run end to end through the real
// arcanum-split-issue/scripts/spec_flow_draft.sh shim and engine_dispatch's
// --native-only mode. There is no shell twin, so there is no parity spec:
// this spec proves the shim reaches core/bin/arcanum in every non-docker
// engine.mode, and that under engine.mode=docker, with its
// migration-status.json status `docker` and no `--needs`, it reaches
// `docker run` (a passthrough fake `docker`) with the repo mount only, and
// falls back to native on the host with the "Docker is unavailable" warning
// when the daemon is down. The command only touches local files, so no
// GitHub access is faked.
describe('arcanum-split-issue spec-flow-draft native-only routing (via the real spec_flow_draft.sh shim)', () => {
  let repo;
  let homeDir;
  let env;

  /**
   * @param {...string} args - the shim's arguments.
   * @returns {Promise<{stdout: string, stderr: string, code: number}>} the result.
   */
  const runShim = (...args) => runCommand([SHIM_SCRIPT, ...args], repo.repoPath, env);

  /**
   * Seeds the split manifest and one draft.
   * @param {object} manifest - the manifest.
   * @returns {Promise<void>} resolves once written.
   */
  async function seed(manifest) {
    await mkdir(path.join(repo.repoPath, ISSUES_DIR), { recursive: true });
    await writeFile(path.join(repo.repoPath, ISSUES_DIR, '7.split.json'), JSON.stringify(manifest));
    await writeFile(path.join(repo.repoPath, DRAFT), '# Generate the spec\n\nBody.\n');
  }

  beforeEach(async () => {
    repo = await createGitFixtureRepo();
    homeDir = await createTempDir('arcanum-core-spec-flow-draft-home-');
    env = { PATH: process.env.PATH, HOME: homeDir };
  });

  afterEach(async () => {
    await Promise.all([repo.cleanup(), removeTempDir(homeDir)]);
  });

  [undefined, 'shell', 'native'].forEach((mode) => {
    describe(`with engine.mode ${mode === undefined ? 'unset' : mode}`, () => {
      beforeEach(async () => {
        if (mode !== undefined) {
          await seedEngineMode(repo, mode);
        }
      });

      it('suggest-hub prints the kebab-cased hub path', async () => {
        expect(await runShim(repo.repoPath, '7', 'suggest-hub', 'Spec-first split flow!')).toEqual({
          stdout: 'HUB=docs/agents/specs/spec-first-split-flow/specs.md\n', stderr: '', code: 0
        });
      });

      it('hub records a valid path', async () => {
        await seed({ flow: 'specs-first', hub: null, types: {} });

        expect(await runShim(repo.repoPath, '7', 'hub', HUB)).toEqual({ stdout: `HUB=${HUB}\n`, stderr: '', code: 0 });
        expect(JSON.parse(await readFile(path.join(repo.repoPath, ISSUES_DIR, '7.split.json'), 'utf8')).hub)
          .toEqual(HUB);
      });

      it('hub exits 2 with ERROR= on a rejected path', async () => {
        await seed({ flow: 'specs-first', hub: null, types: {} });

        const result = await runShim(repo.repoPath, '7', 'hub', 'docs/agents/specs/../x.md');

        expect(result.code).toEqual(2);
        expect(result.stdout).toMatch(/^ERROR=Invalid spec hub path/);
      });

      it('hub exits 1 without a recorded flow', async () => {
        const result = await runShim(repo.repoPath, '7', 'hub', HUB);

        expect(result.code).toEqual(1);
        expect(result.stdout).toEqual('');
        expect(result.stderr).toContain('no spec flow recorded');
      });

      it('type stamps the pointer into the draft', async () => {
        await seed({ flow: 'specs-first', hub: HUB, types: {} });

        expect(await runShim(repo.repoPath, '7', 'type', DRAFT, 'generation')).toEqual({
          stdout: 'TYPE=generation\n', stderr: '', code: 0
        });
        expect(await readFile(path.join(repo.repoPath, DRAFT), 'utf8'))
          .toEqual(`# Generate the spec\n\n${POINTER}\n\nBody.\n`);
      });

      it('check exits 2 with STATUS=invalid and a REASON= for an incomplete set', async () => {
        await seed({ flow: 'specs-first', hub: HUB, types: { '7_01_generate.md': 'generation' } });

        expect(await runShim(repo.repoPath, '7', 'check')).toEqual({
          stdout: 'STATUS=invalid\nREASON=expected implementation_split at position 2, got nothing\n',
          stderr: '',
          code: 2
        });
      });

      it('check is ok without a manifest', async () => {
        expect(await runShim(repo.repoPath, '7', 'check')).toEqual({ stdout: 'STATUS=ok\n', stderr: '', code: 0 });
      });

      it('exits 1 on an unknown subcommand', async () => {
        const result = await runShim(repo.repoPath, '7', 'bogus');

        expect(result.code).toEqual(1);
        expect(result.stdout).toEqual('');
        expect(result.stderr).toContain('unknown subcommand');
      });
    });
  });

  describe('with engine.mode docker', () => {
    let fakeDocker;

    /**
     * Seeds `engine.mode=docker` and puts a fake `docker` first on `PATH`.
     * @param {object} [options] - `createFakeDockerBin` options.
     * @returns {Promise<void>} resolves once set up.
     */
    async function useDocker(options = { mode: 'passthrough' }) {
      fakeDocker = await createFakeDockerBin(options);
      env = { ...env, PATH: `${fakeDocker.binDir}${path.delimiter}${env.PATH}` };
      await seedEngineMode(repo, 'docker');
    }

    afterEach(async () => {
      await fakeDocker.cleanup();
    });

    it('suggest-hub runs in docker with the repo mount only', async () => {
      await useDocker();

      expect(await runShim(repo.repoPath, '7', 'suggest-hub', 'My Topic')).toEqual({
        stdout: 'HUB=docs/agents/specs/my-topic/specs.md\n', stderr: '', code: 0
      });
      expectRepoMountOnlyRun(
        await fakeDocker.readCalls(), repo.repoPath, [COMMAND, repo.repoPath, '7', 'suggest-hub', 'My Topic']
      );
    });

    it('type runs in docker and stamps the draft under the repo mount', async () => {
      await useDocker();
      await seed({ flow: 'specs-inline', hub: HUB, types: {} });

      expect(await runShim(repo.repoPath, '7', 'type', DRAFT, 'generation')).toEqual({
        stdout: 'TYPE=generation\n', stderr: '', code: 0
      });
      expect(await readFile(path.join(repo.repoPath, DRAFT), 'utf8')).toContain(POINTER);
      expectRepoMountOnlyRun(
        await fakeDocker.readCalls(), repo.repoPath, [COMMAND, repo.repoPath, '7', 'type', DRAFT, 'generation']
      );
    });

    it('falls back to native on the host with the Docker-unavailable warning when the daemon is down', async () => {
      await useDocker({ inspect: DOCKER_PRESETS.daemonDown });

      expect(await runShim(repo.repoPath, '7', 'check')).toEqual({
        stdout: 'STATUS=ok\n',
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
