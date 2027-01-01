import { access, chmod, cp, mkdir, readFile, symlink, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { REPO_ROOT, runCommand } from '../utils/runCommand.js';
import { createTempDir, removeTempDir } from '../utils/tempDir.js';

/**
 * A throwaway copy of the migration runner (`arcanum/_lib` plus the
 * `arcanum/migrations/*.sh` scripts, with no shipped version folder), so
 * a spec can define the version folders it needs, run against a temp
 * repo, `HOME` and harness directory.
 */
export class MigrationRunnerWorld {
  /**
   * @returns {Promise<MigrationRunnerWorld>} a new world with an empty
   *   home, no harness folder and no version folder.
   */
  static async create() {
    const world = new MigrationRunnerWorld(await createTempDir('arcanum-core-migrations-'));

    await world.#install();

    return world;
  }

  /**
   * @param {string} root - the world's temp dir.
   */
  constructor(root) {
    this.root = root;
    this.home = path.join(root, 'home');
    this.harnessDir = path.join(root, 'claude');
    this.repo = path.join(root, 'repo');
    this.migrations = path.join(root, 'install', 'arcanum', 'migrations');
    this.harnessFile = path.join(this.harnessDir, 'arcanum-config.json');
    this.sharedFile = path.join(this.home, '.arcanum', 'config.json');
    this.errorsFile = path.join(this.repo, '.claude', 'state', 'arcanum-errors.json');
  }

  /**
   * @returns {Promise<void>} resolves once the temp dir is removed.
   */
  async destroy() {
    await removeTempDir(this.root);
  }

  /**
   * Define a version folder. Each entry is `{ id, origin, appliesTo,
   * skippable, body }`: a `script` entry whose `run` appends
   * `<version>/<id>` to the runs log and then executes `body`, with
   * `global_config.sh` sourced.
   * @param {string} version - the folder name.
   * @param {object[]} entries - the entries, in run order.
   * @returns {Promise<void>} resolves once written.
   */
  async addVersion(version, entries) {
    const dir = path.join(this.migrations, 'repos', version);
    const manifest = [];

    await mkdir(dir, { recursive: true });

    for (const { id = '001', origin, appliesTo = 'global', skippable = false, body = ':' } of entries) {
      const file = `${id}.sh`;
      const entry = { id, type: 'script', file, skippable, applies_to: appliesTo };

      manifest.push(origin === undefined ? entry : { ...entry, origin });
      await this.#writeScript(path.join(dir, file), [
        '#!/usr/bin/env bash',
        'set -euo pipefail',
        'source "$(dirname "$0")/../../../_lib/global_config.sh"',
        'case "$1" in',
        `  config) echo '{"skippable": ${skippable}}' ;;`,
        '  run)',
        `    echo '${version}/${id}' >> '${path.join(this.root, 'runs.log')}'`,
        `    ${body}`,
        '    ;;',
        'esac'
      ].join('\n'));
    }

    await writeFile(path.join(dir, 'migrations.json'), JSON.stringify(manifest));
  }

  /**
   * Copy one shipped `script` migration, and its manifest entry, into a
   * version folder of this world.
   * @param {string} version - the folder name.
   * @param {string} script - the shipped script's absolute path.
   * @returns {Promise<void>} resolves once copied.
   */
  async addShippedEntry(version, script) {
    const dir = path.join(this.migrations, 'repos', version);
    const manifest = JSON.parse(await readFile(path.join(path.dirname(script), 'migrations.json'), 'utf8'));
    const entry = manifest.find(({ file }) => file === path.basename(script));

    await mkdir(dir, { recursive: true });
    await cp(script, path.join(dir, path.basename(script)));
    await writeFile(path.join(dir, 'migrations.json'), JSON.stringify([entry]));
  }

  /**
   * Copy a whole shipped version folder into this world.
   * @param {string} version - the folder name in this world.
   * @param {string} source - the shipped folder's absolute path.
   * @returns {Promise<void>} resolves once copied.
   */
  async addShippedFolder(version, source) {
    await cp(source, path.join(this.migrations, 'repos', version), { recursive: true });
  }

  /**
   * Link `core/` and `shared/` into the world's install, for migrations
   * that call an `engine_dispatch` script.
   * @returns {Promise<void>} resolves once linked.
   */
  async linkNativeEngine() {
    for (const name of ['core', 'shared']) {
      await symlink(path.join(REPO_ROOT, name), path.join(this.root, 'install', name));
    }
  }

  /**
   * Run one of the runner scripts against the world's repo, with no TTY.
   * @param {string} script - e.g. `run.sh`.
   * @param {string[]} [args] - arguments placed before `--repo <repo>`.
   * @param {object} [env] - env overrides; an `undefined` value unsets.
   * @returns {Promise<{stdout: string, stderr: string, code: number}>} the result.
   */
  async run(script, args = [], env = {}) {
    const full = {
      ...process.env,
      HOME: this.home,
      CLAUDE_CONFIG_DIR: this.harnessDir,
      ARCANUM_TTY_DEVICE: path.join(this.root, 'missing-tty'),
      ...env
    };
    const unset = [
      'ARCANUM_IN_DOCKER', 'ARCANUM_GLOBAL_WRITE_FAILURES', 'ARCANUM_MIGRATIONS_HARNESS_FOLDER',
      ...Object.keys(env).filter((name) => env[name] === undefined)
    ];

    unset.filter((name) => env[name] === undefined).forEach((name) => delete full[name]);

    return runCommand(
      [path.join(this.migrations, script), ...args, '--repo', this.repo], this.repo, full
    );
  }

  /**
   * @param {object} [env] - env overrides, as in `run`.
   * @returns {Promise<{stdout: string, stderr: string, code: number}>} `run.sh apply --all`.
   */
  async applyAll(env = {}) {
    return this.run('run.sh', ['apply', '--all'], env);
  }

  /**
   * @param {object} [env] - env overrides, as in `run`.
   * @returns {Promise<string[]>} the stdout lines of `run.sh check`.
   */
  async check(env = {}) {
    const { stdout } = await this.run('run.sh', ['check'], env);

    return stdout.split('\n').filter((line) => line !== '');
  }

  /**
   * @returns {Promise<string[]>} the `<version>/<id>` of every entry run,
   *   in run order.
   */
  async runs() {
    const log = await this.read(path.join(this.root, 'runs.log'));

    return log === null ? [] : log.split('\n').filter((line) => line !== '');
  }

  /**
   * Write a file, creating its parent directory.
   * @param {string} file - the absolute path.
   * @param {string|object} content - a raw string, or a value to serialize.
   * @returns {Promise<void>} resolves once written.
   */
  async write(file, content) {
    await mkdir(path.dirname(file), { recursive: true });
    await writeFile(file, typeof content === 'string' ? content : JSON.stringify(content));
  }

  /**
   * @param {string} file - the absolute path.
   * @returns {Promise<?string>} the content, or `null` when missing.
   */
  async read(file) {
    try {
      return await readFile(file, 'utf8');
    } catch {
      return null;
    }
  }

  /**
   * @param {string} file - a global config file.
   * @returns {Promise<?string>} its `.migrations.version`, or `null`.
   */
  async pointer(file) {
    const content = await this.read(file);

    return content === null ? null : JSON.parse(content).migrations?.version ?? null;
  }

  /**
   * @param {string} file - the path to check.
   * @returns {Promise<boolean>} whether it exists.
   */
  async exists(file) {
    try {
      await access(file);
      return true;
    } catch {
      return false;
    }
  }

  async #install() {
    const source = path.join(REPO_ROOT, 'arcanum');
    const target = path.dirname(this.migrations);

    await mkdir(this.home);
    await mkdir(this.repo);
    await cp(path.join(source, '_lib'), path.join(target, '_lib'), { recursive: true });
    await mkdir(path.join(this.migrations, 'repos'), { recursive: true });
    await cp(path.join(source, 'migrations'), this.migrations, {
      recursive: true,
      filter: (file) => path.basename(file) !== 'repos'
    });
  }

  async #writeScript(file, content) {
    await writeFile(file, `${content}\n`);
    await chmod(file, 0o755);
  }
}
