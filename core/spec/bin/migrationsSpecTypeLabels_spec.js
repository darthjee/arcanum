import { mkdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import SpecTypeLabels from '../../lib/utils/spec-hub/SpecTypeLabels.js';
import { seedGithubLikeRepo } from '../support/factories/githubParitySetup.js';
import { createFakeGhBin } from '../support/utils/fakeGhBin.js';
import { createGitFixtureRepo } from '../support/utils/gitFixtureRepo.js';
import { REPO_ROOT, runCommand } from '../support/utils/runCommand.js';

// Contract spec for the `next/002` (repo: GitHub labels) and `next/003`
// (local: init-claude-config.json) migrations that provision the five spec
// type labels (issue #965). NOT a parity spec: the migration scripts have
// no native counterpart. Each script runs with cwd = a temp git repo whose
// `origin` is github.com-shaped, with the fake `gh`
// (spec/support/utils/fakeGhBin.js) first on `PATH` and its
// `FAKE_GH_CALL_LOG` recording every `gh` invocation — no network.

const MIGRATIONS_DIR = path.join(REPO_ROOT, 'arcanum', 'migrations', 'repos', 'next');
const SCRIPT_REPO = path.join(MIGRATIONS_DIR, '002.sh');
const SCRIPT_LOCAL = path.join(MIGRATIONS_DIR, '003.sh');
const REPO_REF = 'darthjee/arcanum-github-fixture';
const CONFIG = '.claude/state/init-claude-config.json';
const TYPES = SpecTypeLabels.TYPES;

describe('next/ spec type label migrations', () => {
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
   * @returns {Promise<string[]>} the recorded `gh` calls, one per entry.
   */
  async function ghCalls() {
    try {
      return (await readFile(callLog, 'utf8')).split('\n').filter(Boolean);
    } catch {
      return [];
    }
  }

  /**
   * @param {string} prefix - the `gh` subcommand prefix, e.g. `label create`.
   * @returns {Promise<string[]>} the recorded calls starting with it.
   */
  async function callsStartingWith(prefix) {
    return (await ghCalls()).filter((call) => call.startsWith(prefix));
  }

  /**
   * @param {{name: string, color: string}} entry - a type entry.
   * @returns {string} the expected recorded `gh label create` call.
   */
  const createCall = ({ name, color }) => `label create ${name} -R ${REPO_REF} --color ${color}`;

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

  [['002', SCRIPT_REPO], ['003', SCRIPT_LOCAL]].forEach(([id, script]) => {
    it(`${id}.sh config prints {"skippable": true}`, async () => {
      const result = await runMigration(script, 'config');

      expect(result).toEqual({ stdout: '{"skippable": true}\n', stderr: '', code: 0 });
    });
  });

  describe('002.sh run (GitHub labels)', () => {
    it('creates all five labels with the canonical colours when none exist', async () => {
      const result = await runMigration(SCRIPT_REPO, 'run', { FAKE_GH_REPO_LABELS: 'Bug\nSplit' });

      expect(result.code).toEqual(0);
      expect(await callsStartingWith('label create')).toEqual(TYPES.map(createCall));
    });

    it('creates only the missing ones, matching existing names ignoring case', async () => {
      const result = await runMigration(SCRIPT_REPO, 'run', { FAKE_GH_REPO_LABELS: 'Bug\nspec fold\nSpec Split' });

      expect(result.code).toEqual(0);
      expect(await callsStartingWith('label create')).toEqual(
        TYPES.filter(({ name }) => !['Spec Fold', 'Spec Split'].includes(name)).map(createCall)
      );
      expect(result.stdout).toContain(`'Spec Fold' label already present on ${REPO_REF}.`);
    });

    it('never edits an existing label', async () => {
      await runMigration(SCRIPT_REPO, 'run', { FAKE_GH_REPO_LABELS: 'spec fold\nSPEC SPLIT' });

      expect(await callsStartingWith('label edit')).toEqual([]);
    });

    it('makes no create call on a re-run with all five present', async () => {
      const names = TYPES.map(({ name }) => name).join('\n');
      const result = await runMigration(SCRIPT_REPO, 'run', { FAKE_GH_REPO_LABELS: names });

      expect(result.code).toEqual(0);
      expect(await callsStartingWith('label create')).toEqual([]);
      expect(await callsStartingWith('label edit')).toEqual([]);
    });

    it('fails non-zero when the label creation fails', async () => {
      const result = await runMigration(SCRIPT_REPO, 'run', { FAKE_GH_LABEL_WRITE_FAIL: '1' });

      expect(result.code).not.toEqual(0);
    });
  });

  describe('003.sh run (init-claude-config.json)', () => {
    it('does nothing when the config is missing', async () => {
      const result = await runMigration(SCRIPT_LOCAL, 'run');

      expect(result.code).toEqual(0);
      expect(result.stdout).toEqual(`No ${CONFIG}; skipping.\n`);
      await expectAsync(readFile(configPath(), 'utf8')).toBeRejected();
    });

    it('adds the five pairs to an existing config, and is idempotent', async () => {
      await seedConfig([{ name: 'Bug', color: 'b60205' }]);

      const first = await runMigration(SCRIPT_LOCAL, 'run');

      expect(first.code).toEqual(0);
      expect(await configLabels()).toEqual([
        { name: 'Bug', color: 'b60205' },
        ...TYPES.map(({ name, color }) => ({ name, color }))
      ]);

      const rerun = await runMigration(SCRIPT_LOCAL, 'run');

      expect(rerun.code).toEqual(0);
      expect((await configLabels()).length).toEqual(1 + TYPES.length);
    });

    it('leaves an entry with the same name in different casing untouched', async () => {
      const existing = { name: 'spec fold', color: '123456' };

      await seedConfig([existing]);

      const result = await runMigration(SCRIPT_LOCAL, 'run');
      const labels = await configLabels();

      expect(result.code).toEqual(0);
      expect(labels.filter(({ name }) => name.toLowerCase() === 'spec fold')).toEqual([existing]);
      expect(labels.length).toEqual(TYPES.length);
    });
  });
});
