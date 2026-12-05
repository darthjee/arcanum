import { mkdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { runCalls } from '../support/factories/engineDispatchDockerSetup.js';
import { seedEngineMode } from '../support/utils/engineMode.js';
import { createFakeDockerBin } from '../support/utils/fakeDockerBin.js';
import { createGitFixtureRepo } from '../support/utils/gitFixtureRepo.js';
import { REPO_ROOT, runCommand } from '../support/utils/runCommand.js';
import { createTempDir, removeTempDir } from '../support/utils/tempDir.js';

const SHIM_SCRIPT = path.join(REPO_ROOT, 'arcanum-split-issue', 'scripts', 'spec_flow_prompt.sh');
const ISSUES_DIR = 'docs/agents/issues';
const OPTIONS = 'OPTION=specs-first\nOPTION=specs-inline\nOPTION=none\nOPTION=chat\n';

// Routing spec for the native-only arcanum-split-issue-spec-flow-prompt
// command (issue #960), run end to end through the real
// arcanum-split-issue/scripts/spec_flow_prompt.sh shim and engine_dispatch's
// --native-only mode. There is no shell twin, so there is no parity spec:
// this spec proves the shim reaches core/bin/arcanum in every engine.mode,
// that the exit codes and KEY=value lines pass through, and that under
// engine.mode=docker, with its migration-status.json status `host-only`
// (the prompt owns /dev/tty), it runs native on the host with no warning
// and never starts a container.
//
// The shim runs detached (a new session, so /dev/tty cannot be opened):
// prompt mode with the question to ask takes the no-TTY fallback (exit 4).
// The native path's `env -i` keeps only PATH and HOME, so the config tiers
// are seeded in the repo and under the temporary HOME.
describe('arcanum-split-issue spec-flow-prompt native-only routing (via the real spec_flow_prompt.sh shim)', () => {
  let repo;
  let homeDir;
  let env;

  /**
   * @param {...string} args - the shim's arguments.
   * @returns {Promise<{stdout: string, stderr: string, code: number}>} the result.
   */
  const runShim = (...args) => runCommand([SHIM_SCRIPT, ...args], repo.repoPath, env, undefined, { detached: true });

  /**
   * Seeds the repo tier's `arcanum-split-issue` section.
   * @param {object} section - the section.
   * @returns {Promise<void>} resolves once written.
   */
  async function seedRepoConfig(section) {
    const file = path.join(repo.repoPath, '.claude', 'configuration', 'arcanum-repo-config.json');

    await mkdir(path.dirname(file), { recursive: true });
    await writeFile(file, JSON.stringify({ 'arcanum-split-issue': section }));
  }

  /**
   * @param {string} id - the issue id.
   * @returns {Promise<(object|null)>} the recorded manifest, if any.
   */
  async function manifest(id) {
    try {
      return JSON.parse(await readFile(path.join(repo.repoPath, ISSUES_DIR, `${id}.split.json`), 'utf8'));
    } catch {
      return null;
    }
  }

  beforeEach(async () => {
    repo = await createGitFixtureRepo();
    homeDir = await createTempDir('arcanum-core-spec-flow-prompt-home-');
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

      it('--recorded prints empty values when nothing is recorded', async () => {
        expect(await runShim(repo.repoPath, '--issue', '960', '--recorded')).toEqual({
          stdout: 'FLOW=\nHUB=\n', stderr: '', code: 0
        });
      });

      it('--set records the flow and prints it', async () => {
        expect(await runShim(repo.repoPath, '--issue', '960', '--set', 'specs-first')).toEqual({
          stdout: 'FLOW=specs-first\n', stderr: '', code: 0
        });
        expect(await manifest('960')).toEqual({ flow: 'specs-first', hub: null, types: {} });
        expect((await runShim(repo.repoPath, '--issue', '960', '--recorded')).stdout).toEqual('FLOW=specs-first\nHUB=\n');
      });

      it('--set exits 2 on an invalid flow, recording nothing', async () => {
        const result = await runShim(repo.repoPath, '--issue', '960', '--set', 'chat');

        expect(result.code).toEqual(2);
        expect(result.stdout).toEqual('');
        expect(result.stderr).toContain('invalid flow \'chat\'');
        expect(await manifest('960')).toBeNull();
      });

      it('exits 4 with the chat fallback, the default and every option, without a TTY', async () => {
        expect(await runShim(repo.repoPath, '--issue', '960')).toEqual({
          stdout: `FALLBACK=chat\nDEFAULT=none\n${OPTIONS}`, stderr: '', code: 4
        });
        expect(await manifest('960')).toBeNull();
      });

      it('reports the configured flow as the fallback default', async () => {
        await seedRepoConfig({ spec_flow: 'specs-inline' });

        expect((await runShim(repo.repoPath, '--issue', '960')).stdout)
          .toEqual(`FALLBACK=chat\nDEFAULT=specs-inline\n${OPTIONS}`);
      });

      it('answers from the config without a TTY when ask_spec_flow is false', async () => {
        await seedRepoConfig({ spec_flow: 'specs-first', ask_spec_flow: false });

        expect(await runShim(repo.repoPath, '--issue', '960')).toEqual({
          stdout: 'FLOW=specs-first\nSOURCE=repo\n', stderr: '', code: 0
        });
        expect((await manifest('960')).flow).toEqual('specs-first');
      });

      it('warns and still asks (exit 4) on an invalid spec_flow, even with ask_spec_flow false', async () => {
        await seedRepoConfig({ spec_flow: 'later', ask_spec_flow: false });

        const result = await runShim(repo.repoPath, '--issue', '960');

        expect(result.code).toEqual(4);
        expect(result.stdout).toContain('DEFAULT=none\n');
        expect(result.stderr).toContain('unrecognized arcanum-split-issue.spec_flow value \'later\'');
      });

      it('exits 1 on a missing --issue', async () => {
        const result = await runShim(repo.repoPath);

        expect(result.code).toEqual(1);
        expect(result.stdout).toEqual('');
        expect(result.stderr).toContain('Usage:');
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

    it('runs native on the host, with no warning and no container', async () => {
      expect(await runShim(repo.repoPath, '--issue', '960')).toEqual({
        stdout: `FALLBACK=chat\nDEFAULT=none\n${OPTIONS}`, stderr: '', code: 4
      });
      expect(await runShim(repo.repoPath, '--issue', '960', '--set', 'none')).toEqual({
        stdout: 'FLOW=none\n', stderr: '', code: 0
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
