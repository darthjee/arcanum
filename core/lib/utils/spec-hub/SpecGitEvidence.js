import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import SpecHubPointer from './SpecHubPointer.js';

/** The folder the history walk is scoped to. */
const SPECS_ROOT = 'docs/agents/specs/';

/** Room for a long history; an overflow reads as `unknown`. */
const MAX_BUFFER = 64 * 1024 * 1024;

/** The history walk: one marker per commit, followed by its name-status rows. */
const LOG_ARGS = [
  '-c', 'core.quotePath=false',
  'log', '-M', '--name-status', '--relative', '--no-color', '--no-show-signature',
  '--format=%x00%H', '--', SPECS_ROOT
];

/**
 * The git evidence for an absent spec path, as
 * `docs/agents/specs/spec-first-split-flow/resolver.md#git-evidence-for-missing`
 * defines it. Reports facts only. A missing or broken git is never an
 * error: it gives `history: 'unknown'`. Every call goes through `execFile`
 * with an argument array.
 */
class SpecGitEvidence {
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
   * The history of a path that is absent from the working tree.
   * @param {string} path - the repo-relative path, already validated.
   * @param {object} [options] - the options.
   * @param {boolean} [options.isHub] - whether the path is the hub; only a
   *   hub reports `renamed_to`.
   * @param {Map} [options.cache] - memoises the repository-wide git calls
   *   across the lookups of one resolution.
   * @returns {Promise<{history: ('none'|'deleted'|'unknown'),
   *   commit: (string|null), renamed_to: (string|null)}>} the evidence.
   */
  async for(path, { isHub = false, cache = new Map() } = {}) {
    try {
      if (!await this.#memo(cache, 'readable', () => this.#hasFullHistory())) {
        return SpecGitEvidence.#evidence('unknown');
      }

      if (await this.#inHead(path)) {
        return SpecGitEvidence.#evidence('unknown');
      }

      const events = await this.#memo(cache, 'events', () => this.#events());
      const event = events.find((candidate) => candidate.path === path);

      if (!event) {
        return SpecGitEvidence.#evidence('none');
      }

      const renamedTo = isHub && SpecGitEvidence.#isHubPath(event.renamedTo) ? event.renamedTo : null;

      return SpecGitEvidence.#evidence('deleted', event.commit, renamedTo);
    } catch {
      return SpecGitEvidence.#evidence('unknown');
    }
  }

  /**
   * Compute a value once per cache.
   * @param {Map} cache - the cache.
   * @param {string} key - the entry.
   * @param {Function} compute - produces the value (a promise).
   * @returns {Promise<*>} the memoised value.
   */
  #memo(cache, key, compute) {
    if (!cache.has(key)) {
      cache.set(key, compute());
    }

    return cache.get(key);
  }

  /**
   * Run git in the repo.
   * @param {string[]} args - the git arguments.
   * @returns {Promise<string>} the command's stdout.
   */
  async #git(args) {
    const { stdout } = await this.execFileAsync('git', ['-C', this.repoPath, ...args], {
      maxBuffer: MAX_BUFFER
    });

    return stdout;
  }

  /**
   * Whether the repo is a work tree whose whole history can be read.
   * @returns {Promise<boolean>} false outside a work tree or in a shallow clone.
   */
  async #hasFullHistory() {
    const inside = await this.#git(['rev-parse', '--is-inside-work-tree']);

    if (inside.trim() !== 'true') {
      return false;
    }

    return (await this.#git(['rev-parse', '--is-shallow-repository'])).trim() === 'false';
  }

  /**
   * Whether `HEAD` still holds the path (an uncommitted deletion).
   * @param {string} path - the repo-relative path.
   * @returns {Promise<boolean>} true when it does.
   */
  async #inHead(path) {
    try {
      await this.#git(['cat-file', '-e', `HEAD:./${path}`]);

      return true;
    } catch {
      return false;
    }
  }

  /**
   * Every deletion and rename under the specs root, newest first.
   * @returns {Promise<Array<{commit: string, path: string,
   *   renamedTo: (string|null)}>>} the events, keyed by the old path.
   */
  async #events() {
    const stdout = await this.#git(LOG_ARGS);

    return stdout.split('\0').slice(1).flatMap((chunk) => {
      const [commit, ...rows] = chunk.split('\n');

      return rows
        .map((row) => row.split('\t'))
        .filter(([status]) => status === 'D' || status.startsWith('R'))
        .map(([status, path, renamedTo]) => ({
          commit: commit.trim(),
          path,
          renamedTo: status === 'D' ? null : renamedTo
        }));
    });
  }

  /**
   * Whether a path has a hub shape.
   * @param {(string|null)} path - the path.
   * @returns {boolean} true for a valid hub path.
   */
  static #isHubPath(path) {
    if (!path) {
      return false;
    }

    try {
      SpecHubPointer.format(path);

      return true;
    } catch {
      return false;
    }
  }

  /**
   * Build the evidence shape.
   * @param {string} history - `none`, `deleted` or `unknown`.
   * @param {(string|null)} [commit] - the deleting commit.
   * @param {(string|null)} [renamedTo] - the new hub path.
   * @returns {object} the evidence.
   */
  static #evidence(history, commit = null, renamedTo = null) {
    return { history, commit, renamed_to: renamedTo };
  }
}

export default SpecGitEvidence;
