import { mkdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { seedGithubLikeRepo } from '../support/factories/githubParitySetup.js';
import { createFakeGhBin } from '../support/utils/fakeGhBin.js';
import { createGitFixtureRepo } from '../support/utils/gitFixtureRepo.js';
import { REPO_ROOT, runCommand } from '../support/utils/runCommand.js';

// Contract spec for the two pending migrations that provision the
// `Needs Input` label (issue #1026): 001 (repo: GitHub labels) and 002
// (local: init-claude-config.json). NOT a parity spec: the migration
// scripts have no native counterpart. Each script runs with cwd = a temp
// git repo whose `origin` is github.com-shaped, with the fake `gh` first
// on `PATH` recording every invocation — no network.

const SCRIPT_REPO = path.join(REPO_ROOT, 'arcanum/migrations/repos/2.7.1/001.sh');
const SCRIPT_LOCAL = path.join(REPO_ROOT, 'arcanum/migrations/repos/2.7.1/002.sh');
const REPO_REF = 'darthjee/arcanum-github-fixture';
const CONFIG = '.claude/state/init-claude-config.json';
const LABEL = { name: 'Needs Input', color: 'd93f0b' };

describe('Needs Input label migrations', () => {
  let repo;
  let fakeGh;
  let callLog;

  beforeEach(async () => {
    repo = await createGitFixtureRepo();
    fakeGh = await createFakeGhBin();
    callLog = path.join(fakeGh.binDir, 'calls.log');
    await seedGithubLikeRepo(repo);
  });

  afterEach(async () => {
    await Promise.all([repo.cleanup(), fakeGh.cleanup()]);
  });

  /**
   * Run a migration script in the fixture repo with the fake `gh`.
   * @param {string} script - the migration script's absolute path.
   * @param {string} subcommand - `config` or `run`.
   * @param {object} [ghVars] - `FAKE_GH_*` env overrides.
   * @returns {Promise<{stdout: string, stderr: string, code: number}>} the result.
   */
  function runMigration(script, subcommand, ghVars = {}) {
    const env = {
      ...process.env,
      PATH: `${fakeGh.binDir}:${process.env.PATH}`,
      FAKE_GH_CALL_LOG: callLog,
      ...ghVars
    };

    return runCommand([script, subcommand], repo.repoPath, env);
  }

  /**
   * @param {string} prefix - the `gh` subcommand prefix, e.g. `label create`.
   * @returns {Promise<string[]>} the recorded calls starting with it.
   */
  async function callsStartingWith(prefix) {
    const log = await readFile(callLog, 'utf8').catch(() => '');

    return log.split('\n').filter((call) => call.startsWith(prefix));
  }

  /**
   * @returns {string} the label-config path inside the fixture repo.
   */
  function configPath() {
    return path.join(repo.repoPath, CONFIG);
  }

  /**
   * @param {object[]} labels - the `{name, color}` entries to seed.
   * @returns {Promise<void>} resolves once written.
   */
  async function seedConfig(labels) {
    await mkdir(path.dirname(configPath()), { recursive: true });
    await writeFile(configPath(), `${JSON.stringify({ labels })}\n`);
  }

  /**
   * @returns {Promise<object[]>} the label-config's `labels` array.
   */
  async function configLabels() {
    return JSON.parse(await readFile(configPath(), 'utf8')).labels;
  }

  [['001', SCRIPT_REPO], ['002', SCRIPT_LOCAL]].forEach(([id, script]) => {
    it(`${id}.sh config prints {"skippable": true}`, async () => {
      const result = await runMigration(script, 'config');

      expect(result).toEqual({ stdout: '{"skippable": true}\n', stderr: '', code: 0 });
    });
  });

  describe('001.sh run (GitHub label)', () => {
    it('creates the label when it is missing', async () => {
      const result = await runMigration(SCRIPT_REPO, 'run', { FAKE_GH_REPO_LABELS: 'Bug\nAutomated' });

      expect(result).toEqual({
        stdout: `Created 'Needs Input' label on ${REPO_REF}.\n`, stderr: '', code: 0
      });
      expect(await callsStartingWith('label create')).toEqual([
        `label create ${LABEL.name} -R ${REPO_REF} --color ${LABEL.color}`
      ]);
    });

    it('leaves a label already present in any casing untouched, on every run', async () => {
      const expected = {
        stdout: `'Needs Input' label already present on ${REPO_REF}.\n`, stderr: '', code: 0
      };

      for (let run = 0; run < 2; run += 1) {
        const result = await runMigration(SCRIPT_REPO, 'run', { FAKE_GH_REPO_LABELS: 'Bug\nneeds input' });

        expect(result).toEqual(expected);
      }

      expect(await callsStartingWith('label create')).toEqual([]);
      expect(await callsStartingWith('label edit')).toEqual([]);
    });

    it('fails non-zero when the label creation fails', async () => {
      const result = await runMigration(SCRIPT_REPO, 'run', { FAKE_GH_LABEL_WRITE_FAIL: '1' });

      expect(result.code).not.toEqual(0);
    });
  });

  describe('002.sh run (init-claude-config.json)', () => {
    it('does nothing when the config is missing', async () => {
      const result = await runMigration(SCRIPT_LOCAL, 'run');

      expect(result).toEqual({ stdout: `No ${CONFIG}; skipping.\n`, stderr: '', code: 0 });
      await expectAsync(readFile(configPath(), 'utf8')).toBeRejected();
    });

    it('adds the pair to an existing config, and is idempotent', async () => {
      await seedConfig([{ name: 'Bug', color: 'b60205' }]);

      const first = await runMigration(SCRIPT_LOCAL, 'run');

      expect(first).toEqual({ stdout: `Added 'Needs Input:d93f0b' to ${CONFIG}.\n`, stderr: '', code: 0 });

      const rerun = await runMigration(SCRIPT_LOCAL, 'run');

      expect(rerun).toEqual({ stdout: `'Needs Input' already present in ${CONFIG}.\n`, stderr: '', code: 0 });
      expect(await configLabels()).toEqual([{ name: 'Bug', color: 'b60205' }, LABEL]);
    });

    it('leaves an entry with the same name in different casing untouched', async () => {
      const existing = { name: 'needs input', color: '123456' };

      await seedConfig([existing]);

      const result = await runMigration(SCRIPT_LOCAL, 'run');

      expect(result.code).toEqual(0);
      expect(await configLabels()).toEqual([existing]);
    });
  });
});
