import { execFile } from 'node:child_process';
import { cp, mkdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { promisify } from 'node:util';
import { seedGithubLikeRepo } from '../support/factories/githubParitySetup.js';
import { MigrationRunnerWorld } from '../support/factories/migrationRunnerWorld.js';
import { createFakeLabelGhBin } from '../support/utils/fakeLabelGhBin.js';
import { createGitFixtureRepo } from '../support/utils/gitFixtureRepo.js';
import { REPO_ROOT, runCommand } from '../support/utils/runCommand.js';

// Contract spec for the two migrations that unify the `Needs Input` label
// into `Question` (issue #1152): 001 (repo: GitHub labels, issues and PRs)
// and 002 (local: init-claude-config.json). NOT a parity spec: the
// migration scripts have no native counterpart. `gh` is the stateful fake
// (spec/support/utils/fakeLabelGhBin.js) — no network.
//
// The scripts are located in `next/`, or in the version folder the release
// moves them to.

const execFileAsync = promisify(execFile);
const REPOS = path.join(REPO_ROOT, 'arcanum/migrations/repos');
const MARKER = /unify the `Needs Input` label/;
const REPO_REF = 'darthjee/arcanum-github-fixture';
const CONFIG = '.claude/state/init-claude-config.json';
const OLD = { name: 'Needs Input', color: 'd93f0b' };
const QUESTION = { name: 'Question', color: '5319e7' };
const DEFAULT_QUESTION = { name: 'question', color: 'd876e3' };
// For the specs spawning dozens of processes (every fake `gh` call is a
// node process): too slow for Jasmine's 5s default on a small CI machine.
const TIMEOUT = 30000;
// More than the 30 items a single, unpaginated listing returns.
const MANY = 35;

/**
 * @returns {Promise<string>} the folder holding this issue's migrations.
 */
async function migrationsFolder() {
  const { stdout } = await execFileAsync('grep', ['-rlE', MARKER.source, REPOS, '--include=001.sh']);

  return path.dirname(stdout.split('\n')[0]);
}

/**
 * @param {number} number - the issue/PR number.
 * @param {string[]} labels - its labels.
 * @param {string} [state] - `open` or `closed`.
 * @returns {object} a fake issue.
 */
const item = (number, labels, state = 'open') => ({ number, labels, state });

describe('Needs Input into Question migrations', () => {
  let folder;
  let repo;
  let gh;

  beforeAll(async () => {
    folder = await migrationsFolder();
  });

  beforeEach(async () => {
    repo = await createGitFixtureRepo();
    gh = await createFakeLabelGhBin();
    await seedGithubLikeRepo(repo);
  });

  afterEach(async () => {
    await Promise.all([repo.cleanup(), gh.cleanup()]);
  });

  /**
   * Run a migration script in the fixture repo with the fake `gh`.
   * @param {string} file - `001.sh` or `002.sh`.
   * @param {string} [subcommand] - `config` or `run`.
   * @returns {Promise<{stdout: string, stderr: string, code: number}>} the result.
   */
  function runMigration(file, subcommand = 'run') {
    const env = { ...process.env, PATH: `${gh.binDir}:${process.env.PATH}` };

    return runCommand([path.join(folder, file), subcommand], repo.repoPath, env);
  }

  /**
   * @param {string} prefix - the `gh` subcommand prefix.
   * @returns {Promise<string[]>} the recorded calls starting with it.
   */
  async function callsStartingWith(prefix) {
    return (await gh.read()).calls.filter((call) => call.startsWith(prefix));
  }

  it('declares 001 as a non-skippable repo entry and 002 as a skippable local one', async () => {
    const manifest = JSON.parse(await readFile(path.join(folder, 'migrations.json'), 'utf8'));
    const entries = manifest.filter(({ file }) => ['001.sh', '002.sh'].includes(file))
      .map(({ file, applies_to: appliesTo, skippable }) => [file, appliesTo, skippable]);

    expect(entries).toEqual([['001.sh', 'repo', false], ['002.sh', 'local', true]]);
    expect((await runMigration('001.sh', 'config')).stdout).toEqual('{"skippable": false}\n');
    expect((await runMigration('002.sh', 'config')).stdout).toEqual('{"skippable": true}\n');
  });

  describe('001.sh run (GitHub)', () => {
    it('renames and recolours the default `question` label, keeping it on its issues', async () => {
      await gh.seed({ labels: [DEFAULT_QUESTION], issues: [item(1, ['question'], 'closed')] });

      const result = await runMigration('001.sh');

      expect(result).toEqual({
        stdout: `Updated 'Question' label on ${REPO_REF}.\nNo 'Needs Input' label on ${REPO_REF}.\n`,
        stderr: '',
        code: 0
      });
      expect((await gh.read()).labels).toEqual([QUESTION]);
      expect((await gh.read()).issues).toEqual([item(1, ['Question'], 'closed')]);
    });

    it('creates `Question` when the repo has neither label', async () => {
      await gh.seed({ labels: [{ name: 'Bug', color: 'b60205' }] });

      const result = await runMigration('001.sh');

      expect(result.code).withContext(result.stderr).toEqual(0);
      expect(result.stdout).toContain(`Created 'Question' label on ${REPO_REF}.\n`);
      expect((await gh.read()).labels).toEqual([{ name: 'Bug', color: 'b60205' }, QUESTION]);
      expect(await callsStartingWith('api')).toEqual([]);
    });

    it('relabels open and closed issues and PRs, with no result cap, then deletes the label', async () => {
      const issues = Array.from({ length: MANY }, (_, index) =>
        item(index + 1, ['needs input'], index % 2 ? 'closed' : 'open'));

      await gh.seed({ labels: [{ ...OLD, name: 'needs input' }], issues });

      const result = await runMigration('001.sh');
      const state = await gh.read();

      expect(result.code).withContext(result.stderr).toEqual(0);
      expect(result.stdout).toContain(`Deleted 'needs input' label from ${REPO_REF}.\n`);
      expect(state.labels).toEqual([QUESTION]);
      expect(state.issues.map(({ labels }) => labels)).toEqual(issues.map(() => ['Question']));
      expect(await callsStartingWith('api --paginate')).toEqual([
        `api --paginate repos/${REPO_REF}/issues?labels=needs%20input&state=all&per_page=100 --jq .[].number`
      ]);
    }, TIMEOUT);

    it('keeps the old label and fails on a partial relabel failure, then finishes on rerun', async () => {
      const issues = [item(1, ['Needs Input']), item(2, ['Needs Input'], 'closed'), item(3, ['Needs Input'])];

      await gh.seed({ labels: [OLD], issues, failRelabel: [2] });

      const failed = await runMigration('001.sh');

      expect(failed.code).toEqual(1);
      expect(failed.stderr).toContain(`Error: could not add 'Question' to #2 on ${REPO_REF}.`);
      expect(failed.stdout).toContain('Added \'Question\' to #3.\n');
      expect((await gh.read()).labels).toEqual([OLD, QUESTION]);
      expect(await callsStartingWith('label delete')).toEqual([]);

      await gh.seed({ failRelabel: [] });

      const rerun = await runMigration('001.sh');
      const state = await gh.read();

      expect(rerun.code).withContext(rerun.stderr).toEqual(0);
      expect(state.labels).toEqual([QUESTION]);
      expect(state.issues.map(({ labels }) => labels)).toEqual([['Question'], ['Question'], ['Question']]);
    }, TIMEOUT);

    it('keeps the old label and fails when the listing fails', async () => {
      await gh.seed({ labels: [OLD], issues: [item(1, ['Needs Input'])], failList: true });

      const result = await runMigration('001.sh');

      expect(result.code).toEqual(1);
      expect((await gh.read()).labels).toEqual([OLD, QUESTION]);
    });

    it('is a harmless rerun after a success', async () => {
      await gh.seed({ labels: [OLD], issues: [item(1, ['Needs Input'])] });
      await runMigration('001.sh');

      const rerun = await runMigration('001.sh');

      expect(rerun.code).withContext(rerun.stderr).toEqual(0);
      expect((await gh.read()).labels).toEqual([QUESTION]);
      expect(await callsStartingWith('label delete')).toEqual([`label delete Needs Input -R ${REPO_REF} --yes`]);
    }, TIMEOUT);

    it('passes the host of a non-github.com origin to `gh api` with --hostname', async () => {
      await execFileAsync('git', ['remote', 'set-url', 'origin', 'git@ghe.example.com:owner/name.git'], {
        cwd: repo.repoPath
      });
      await gh.seed({ labels: [OLD], issues: [item(1, ['Needs Input'])] });

      const result = await runMigration('001.sh');

      expect(result.code).withContext(result.stderr).toEqual(0);
      expect((await callsStartingWith('api')).map((call) => call.split(' ').slice(0, 3).join(' '))).toEqual([
        'api --hostname ghe.example.com', 'api --hostname ghe.example.com'
      ]);
      expect(await callsStartingWith('label list -R ghe.example.com/owner/name')).toHaveSize(1);
    });
  });

  describe('002.sh run (init-claude-config.json)', () => {
    const bug = { name: 'Bug', color: 'b60205' };

    /**
     * @param {object[]} labels - the entries to seed.
     * @returns {Promise<void>} resolves once written.
     */
    async function seedConfig(labels) {
      await mkdir(path.join(repo.repoPath, path.dirname(CONFIG)), { recursive: true });
      await writeFile(path.join(repo.repoPath, CONFIG), `${JSON.stringify({ labels })}\n`);
    }

    /**
     * @returns {Promise<object[]>} the config's `labels` array.
     */
    async function configLabels() {
      return JSON.parse(await readFile(path.join(repo.repoPath, CONFIG), 'utf8')).labels;
    }

    it('does nothing when the config is missing', async () => {
      const result = await runMigration('002.sh');

      expect(result).toEqual({ stdout: `No ${CONFIG}; skipping.\n`, stderr: '', code: 0 });
      await expectAsync(readFile(path.join(repo.repoPath, CONFIG), 'utf8')).toBeRejected();
    });

    it('replaces every `Needs Input` entry, in any casing, with `Question`, and is idempotent', async () => {
      await seedConfig([OLD, bug, { name: 'needs input', color: '123456' }]);

      const first = await runMigration('002.sh');

      expect(first.code).withContext(first.stderr).toEqual(0);
      expect(await configLabels()).toEqual([bug, QUESTION]);

      const rerun = await runMigration('002.sh');

      expect(rerun).toEqual({ stdout: `'Question' already present in ${CONFIG}.\n`, stderr: '', code: 0 });
      expect(await configLabels()).toEqual([bug, QUESTION]);
    });

    it('leaves an existing `question` entry as it is, without adding a second one', async () => {
      await seedConfig([DEFAULT_QUESTION, OLD]);

      const result = await runMigration('002.sh');

      expect(result.code).withContext(result.stderr).toEqual(0);
      expect(await configLabels()).toEqual([DEFAULT_QUESTION]);
    });

    it('adds `Question` to a config with neither entry', async () => {
      await seedConfig([bug]);

      await runMigration('002.sh');

      expect(await configLabels()).toEqual([bug, QUESTION]);
    });
  });

  describe('a run of all pending migrations starting before 2.8.0', () => {
    let world;

    beforeEach(async () => {
      world = await MigrationRunnerWorld.create();

      const install = path.join(world.root, 'install');

      await cp(path.join(REPO_ROOT, 'init-claude'), path.join(install, 'init-claude'), { recursive: true });
      await world.linkNativeEngine();
      await world.addShippedFolder('2.8.0', path.join(REPOS, '2.8.0'));
      // `next` is never pending; the release renames it to a version.
      await world.addShippedFolder('99.0.0', folder);
      await execFileAsync('git', ['init', '--quiet'], { cwd: world.repo });
      await execFileAsync('git', ['remote', 'add', 'origin', `git@github.com:${REPO_REF}.git`], {
        cwd: world.repo
      });
    });

    afterEach(async () => {
      await world.destroy();
    });

    it('ends up with only `Question`, on GitHub and in the local config', async () => {
      const config = path.join(world.repo, CONFIG);

      await world.write(config, { labels: [] });
      await gh.seed({ labels: [DEFAULT_QUESTION] });

      const result = await world.applyAll({ PATH: `${gh.binDir}:${process.env.PATH}` });

      expect(result.code).withContext(result.stdout + result.stderr).toEqual(0);
      expect(await callsStartingWith('label create Needs Input')).toHaveSize(1);
      expect((await gh.read()).labels).toEqual([QUESTION]);
      expect(JSON.parse(await world.read(config)).labels).toEqual([QUESTION]);
    }, TIMEOUT);
  });
});
