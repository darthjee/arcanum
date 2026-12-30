import { readdir, readFile } from 'node:fs/promises';
import path from 'node:path';
import SpecHubMetadata from '../../utils/spec-hub/SpecHubMetadata.js';
import SpecHubPointer from '../../utils/spec-hub/SpecHubPointer.js';
import SpecResolver from '../../utils/spec-hub/SpecResolver.js';
import SpecRevision from '../../utils/spec-hub/SpecRevision.js';

const USAGE = 'Usage: spec-drift <repo_path> (<plan_dir> | --stamp <hub_path>)';

const STAMP_FLAG = '--stamp';

const PLAN_FILE = 'plan.md';

const SPEC_LINE_PATTERN = /^Spec: \[[^\]]*\]\(([^)\s]+)\)/m;

const REVISION_LINE_PATTERN = /^Spec revision: `(sha256:[0-9a-f]{64})`/m;

/** The prefix a hub's H1 may carry. */
const TITLE_PREFIX_PATTERN = /^Spec: */;

/**
 * Native-only `spec-drift` entrypoint: computes the content-hash revision of
 * a spec hub and its parts (`--stamp <hub_path>`), or compares the revision
 * stamped in a plan with the current one (`<plan_dir>`). It only reports;
 * what to do about a drift is the caller's decision.
 */
class SpecDrift {
  /**
   * @param {import('../../context/RepoContext.js').default} repoContext -
   *   the target repo's context (provides `repoPath`).
   * @param {object} [deps] - injectable collaborators, for testing.
   * @param {SpecResolver} [deps.resolver] - the spec resolver.
   */
  constructor(repoContext, {
    resolver = new SpecResolver({ repoPath: repoContext.repoPath })
  } = {}) {
    this._repoContext = repoContext;
    this._resolver = resolver;
  }

  /**
   * Stamp or check, depending on the arguments.
   * @param {...string} args - `<plan_dir>` or `--stamp <hub_path>`.
   * @returns {Promise<string>} the command's stdout.
   * @throws {Error} on a usage error, an unusable plan or hub path, or a
   *   file that cannot be read.
   */
  async run(...args) {
    if (args.length === 2 && args[0] === STAMP_FLAG) {
      return this.#stamp(args[1]);
    }

    if (args.length === 1 && args[0] !== '' && !args[0].startsWith('-')) {
      return SpecDrift.#lines(await this.check(args[0]));
    }

    throw new Error(USAGE);
  }

  /**
   * Print the current revision of a hub and the `Spec:` line a plan must
   * carry for it.
   * @param {string} hub - the repo-relative hub path.
   * @returns {Promise<string>} the `REVISION=` and `SPEC_LINE=` lines.
   * @throws {Error} when the hub is not ready.
   */
  async #stamp(hub) {
    const current = await this.#current(hub);

    if (current.state !== 'ready') {
      throw new Error(`the spec at ${hub} is not ready (${current.reason})`);
    }

    const title = await this.#title(hub);

    return `REVISION=${current.revision}\nSPEC_LINE=Spec: [${title}](${hub})\n`;
  }

  /**
   * The link text of a ready hub's `Spec:` line: its first H1 without a
   * leading `Spec: `, brackets or line breaks, else the topic slug.
   * @param {string} hub - the repo-relative hub path.
   * @returns {Promise<string>} the title.
   */
  async #title(hub) {
    const content = await readFile(path.join(this._repoContext.repoPath, hub), 'utf8');
    const title = (SpecHubMetadata.title(content) ?? '')
      .replace(TITLE_PREFIX_PATTERN, '')
      .replace(/[[\]\r\n]/g, '')
      .trim();

    if (title !== '') {
      return title;
    }

    return path.posix.basename(hub) === 'specs.md'
      ? path.posix.basename(path.posix.dirname(hub))
      : path.posix.basename(hub, '.md');
  }

  /**
   * Compare the revision stamped in a plan with the current one.
   * @param {string} planDir - the plan directory, relative to the repo or absolute.
   * @returns {Promise<{hub: (string|undefined), stamped: (string|null|undefined),
   *   revision: (string|undefined), drift: ('no_spec'|'missing'|'unstamped'|'changed'|'none')}>}
   *   the plan's hub, its stamped revision, the current revision and the drift.
   * @throws {Error} when the plan has no `plan.md` or a hub path is not allowed.
   */
  async check(planDir) {
    const { hub, stamped } = await this.#readPlan(path.resolve(this._repoContext.repoPath, planDir));

    if (!hub) {
      return { drift: 'no_spec' };
    }

    const current = await this.#current(hub);

    if (current.state === 'missing') {
      return { hub, stamped, drift: 'missing' };
    }

    const revision = current.revision;
    const drift = SpecDrift.#drift(stamped, revision);

    return { hub, stamped, revision, drift };
  }

  /**
   * Classify the stamped revision against the current one.
   * @param {(string|null)} stamped - the plan's revision, if any.
   * @param {string} revision - the current revision.
   * @returns {('unstamped'|'changed'|'none')} the drift.
   */
  static #drift(stamped, revision) {
    if (!stamped) {
      return 'unstamped';
    }

    return stamped === revision ? 'none' : 'changed';
  }

  /**
   * Resolve a hub and hash it when it is ready.
   * @param {string} hub - the repo-relative hub path.
   * @returns {Promise<{state: ('ready'|'missing'|'not_ready'), reason: (string|null),
   *   revision: (string|null)}>} the current state.
   * @throws {Error} when the path is not allowed or the pointer is invalid.
   */
  async #current(hub) {
    if (!SpecHubPointer.isHubPath(hub)) {
      throw new Error(`the hub path "${hub}" is not allowed`);
    }

    const { result, invalidDetail } = await this._resolver.explain(SpecHubPointer.format(hub));

    if (result.state === 'ready') {
      const revision = await SpecRevision.compute(this._repoContext.repoPath, [result.hub, ...result.parts]);

      return { state: 'ready', reason: null, revision };
    }

    if (result.reason === 'invalid') {
      throw new Error(`the spec at ${hub} is invalid: ${invalidDetail}`);
    }

    return { state: 'missing', reason: result.reason, revision: null };
  }

  /**
   * Find the plan's `Spec:` line and the revision stamped beside it. Reads
   * `plan.md` first, then the other top-level `*.md` files, sorted.
   * @param {string} dir - the absolute plan directory.
   * @returns {Promise<{hub: (string|null), stamped: (string|null)}>} what the plan declares.
   * @throws {Error} when `plan.md` does not exist.
   */
  async #readPlan(dir) {
    const plan = await SpecDrift.#readFile(path.join(dir, PLAN_FILE));

    if (plan === null) {
      throw new Error(`no ${PLAN_FILE} in ${dir}`);
    }

    const candidates = [plan];

    if (!SPEC_LINE_PATTERN.test(plan)) {
      const names = (await readdir(dir)).filter((name) => name.endsWith('.md') && name !== PLAN_FILE).sort();

      for (const name of names) {
        candidates.push(await readFile(path.join(dir, name), 'utf8'));
      }
    }

    const content = candidates.find((text) => SPEC_LINE_PATTERN.test(text));

    if (!content) {
      return { hub: null, stamped: null };
    }

    return {
      hub: content.match(SPEC_LINE_PATTERN)[1],
      stamped: content.match(REVISION_LINE_PATTERN)?.[1] ?? null
    };
  }

  /**
   * Read a file, or null when it does not exist.
   * @param {string} file - the absolute path.
   * @returns {Promise<(string|null)>} the content.
   */
  static async #readFile(file) {
    try {
      return await readFile(file, 'utf8');
    } catch (error) {
      if (error.code === 'ENOENT' || error.code === 'ENOTDIR') {
        return null;
      }
      throw error;
    }
  }

  /**
   * Format the four output lines.
   * @param {object} fields - the known fields.
   * @param {string} [fields.hub] - the plan's hub path.
   * @param {string} [fields.stamped] - the plan's stamped revision.
   * @param {string} [fields.revision] - the current revision.
   * @param {string} fields.drift - the drift state.
   * @returns {string} the output.
   */
  static #lines({ hub, stamped, revision, drift }) {
    return [
      ['PLAN_SPEC', hub],
      ['PLAN_REVISION', stamped],
      ['CURRENT_REVISION', revision],
      ['DRIFT', drift]
    ].map(([key, value]) => `${key}=${String(value ?? '').replace(/[\r\n]/g, ' ')}\n`).join('');
  }
}

export default SpecDrift;
