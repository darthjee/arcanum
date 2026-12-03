import { execFile } from 'node:child_process';
import { lstat, mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { promisify } from 'node:util';
import SpecHubPointer from './SpecHubPointer.js';

/** The file name of a directory-layout hub. */
const DIRECTORY_HUB = 'specs.md';

/** A full or abbreviated commit sha (SHA-1 or SHA-256). */
const SHA_PATTERN = /^[0-9a-f]{4,64}$/i;

/** One `ls-tree -z` record of a regular file: `<mode> blob <sha>\t<path>`. */
const FILE_RECORD_PATTERN = /^100\d{3} blob [0-9a-f]+\t([\s\S]+)$/;

/** Room for a large spec file. */
const MAX_BUFFER = 64 * 1024 * 1024;

/**
 * Restores a deleted spec from the parent of its deletion commit, as
 * `docs/agents/specs/spec-first-split-flow/resolver.md#restore-semantics`
 * defines it: only the spec's own files, only absent paths, never
 * overwriting, and never touching the index or committing.
 */
class SpecRestore {
  /**
   * @param {object} options - the options.
   * @param {string} options.repoPath - the repo root.
   * @param {Function} [options.execFileAsync] - promisified `execFile`.
   */
  constructor({ repoPath, execFileAsync = promisify(execFile) }) {
    this.repoPath = repoPath;
    this.execFileAsync = execFileAsync;
  }

  /**
   * Write the spec's absent files as they were in `<commit>^`.
   * @param {object} options - what to restore.
   * @param {string} options.hub - the repo-relative hub path.
   * @param {string} options.commit - the deletion commit (full or short sha).
   *   There is none when the history is `unknown`, so nothing is restored.
   * @param {string[]} [options.paths] - narrows the restore to these files;
   *   when omitted, the hub (single-file layout) or the whole topic
   *   directory is restored.
   * @returns {Promise<string[]>} the restored repo-relative paths, sorted.
   * @throws {Error} on an invalid hub or commit, on a path outside the
   *   spec's own root, on a target below a symlink or a file, and when git
   *   fails. Nothing is written when a check fails.
   */
  async restore({ hub, commit, paths = null }) {
    SpecHubPointer.format(hub);

    if (typeof commit !== 'string' || !SHA_PATTERN.test(commit)) {
      throw new Error(`Cannot restore: "${commit}" is not a commit sha`);
    }

    paths?.forEach((file) => SpecRestore.#assertConfined(hub, file));

    const listed = await this.#filesAt(commit, SpecRestore.#target(hub));

    listed.forEach((file) => SpecRestore.#assertConfined(hub, file));

    const wanted = paths ? listed.filter((file) => paths.includes(file)) : listed;
    const absent = [];

    for (const file of wanted.sort()) {
      if (await this.#isAbsent(file)) {
        absent.push(file);
      }
    }

    const contents = [];

    for (const file of absent) {
      contents.push([file, await this.#git(['show', `${commit}^:./${file}`])]);
    }

    return this.#write(contents);
  }

  /**
   * Run git in the repo.
   * @param {string[]} args - the git arguments.
   * @returns {Promise<Buffer>} the command's stdout.
   */
  async #git(args) {
    const { stdout } = await this.execFileAsync('git', ['-C', this.repoPath, ...args], {
      encoding: 'buffer',
      maxBuffer: MAX_BUFFER
    });

    return stdout;
  }

  /**
   * The regular files under `target` in `<commit>^`.
   * @param {string} commit - the deletion commit.
   * @param {string} target - the topic directory or the single-file hub.
   * @returns {Promise<string[]>} the repo-relative paths.
   */
  async #filesAt(commit, target) {
    const stdout = await this.#git(['ls-tree', '-r', '-z', `${commit}^`, '--', target]);

    return String(stdout)
      .split('\0')
      .map((record) => FILE_RECORD_PATTERN.exec(record)?.[1])
      .filter(Boolean);
  }

  /**
   * Whether a file is absent from the working tree.
   * @param {string} file - the repo-relative path.
   * @returns {Promise<boolean>} true when it can be created.
   * @throws {Error} when a folder above it is a symlink or not a directory.
   */
  async #isAbsent(file) {
    const segments = file.split('/');
    let current = this.repoPath;

    for (const [index, segment] of segments.entries()) {
      current = path.join(current, segment);

      let stats;

      try {
        stats = await lstat(current);
      } catch (error) {
        if (error.code === 'ENOENT') {
          return true;
        }
        throw error;
      }

      if (index < segments.length - 1 && !stats.isDirectory()) {
        throw new Error(`Cannot restore ${file}: ${segments.slice(0, index + 1).join('/')} is not a directory`);
      }
    }

    return false;
  }

  /**
   * Create each file, never overwriting one that appeared meanwhile.
   * @param {Array<[string, Buffer]>} contents - path and content pairs.
   * @returns {Promise<string[]>} the paths actually written.
   */
  async #write(contents) {
    const restored = [];

    for (const [file, content] of contents) {
      const destination = path.join(this.repoPath, file);

      await mkdir(path.dirname(destination), { recursive: true });

      try {
        await writeFile(destination, content, { flag: 'wx' });
        restored.push(file);
      } catch (error) {
        if (error.code !== 'EEXIST') {
          throw error;
        }
      }
    }

    return restored;
  }

  /**
   * The spec's own root: the topic directory, or the single-file hub.
   * @param {string} hub - the repo-relative hub path.
   * @returns {string} the root.
   */
  static #target(hub) {
    return path.posix.basename(hub) === DIRECTORY_HUB ? path.posix.dirname(hub) : hub;
  }

  /**
   * Fail when a path is not inside the spec's own root.
   * @param {string} hub - the repo-relative hub path.
   * @param {string} file - the repo-relative path.
   * @throws {Error} when it is outside.
   */
  static #assertConfined(hub, file) {
    const root = SpecRestore.#target(hub);
    const inside = root === hub
      ? file === hub
      : file.startsWith(`${root}/`) && path.posix.normalize(file) === file;

    if (!inside) {
      throw new Error(`Cannot restore ${file}: it is outside the spec root ${root}`);
    }
  }
}

export default SpecRestore;
