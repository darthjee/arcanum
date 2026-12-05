import { mkdir, readFile, rename, rm, writeFile } from 'node:fs/promises';
import path from 'node:path';
import SpecHubPointer from '../../utils/spec-hub/SpecHubPointer.js';
import SpecTypeLabels from '../../utils/spec-hub/SpecTypeLabels.js';
import { SPEC_FLOWS } from '../../utils/config/SplitFlowConfig.js';

const ISSUES_DIR = 'docs/agents/issues';
const FLOW_A = 'specs-first';
const FLOW_B = 'specs-inline';
const FLOW_NONE = 'none';
const UNBOUNDED = Number.POSITIVE_INFINITY;

/**
 * Error codes carried by the errors `SplitManifest` throws, so a command
 * can map them onto its exit codes without parsing messages.
 */
export const MANIFEST_ERROR = Object.freeze({
  /** The value is not allowed (bad flow, hub or type). */
  INVALID: 'INVALID',
  /** No flow (or flow `none`) is recorded, so the call has no meaning. */
  NO_FLOW: 'NO_FLOW',
  /** The manifest file exists but cannot be parsed. */
  MALFORMED: 'MALFORMED'
});

/**
 * The type keys of `SpecTypeLabels.TYPES` (never a second list).
 * @type {string[]}
 */
export const SPEC_TYPES = Object.freeze(SpecTypeLabels.TYPES.map((entry) => entry.type));

/**
 * The ordered shape of a set per flow: each segment is
 * `[type, min, max]`, consumed in order.
 * @type {{[flow: string]: Array<[string, number, number]>}}
 */
const SET_SHAPES = Object.freeze({
  [FLOW_A]: [
    ['generation', 1, 1],
    ['enhancement', 0, UNBOUNDED],
    ['implementation_split', 1, 1],
    ['fold', 1, 1]
  ],
  [FLOW_B]: [
    ['generation', 1, 1],
    ['enhancement', 0, UNBOUNDED],
    ['implementation', 0, UNBOUNDED],
    ['fold', 1, 1]
  ]
});

/**
 * The flow a type is restricted to, when it is not valid in both.
 * @type {{[key: string]: string}}
 */
const TYPE_FLOW = Object.freeze({
  implementation_split: FLOW_A,
  implementation: FLOW_B
});

/**
 * @param {string} message - the error message.
 * @param {string} code - one of `MANIFEST_ERROR`.
 * @returns {Error} an error carrying `code`.
 */
function manifestError(message, code) {
  return Object.assign(new Error(message), { code });
}

/**
 * Whether a flow is one of the two spec flows (A or B).
 * @param {string|null|undefined} flow - the candidate flow.
 * @returns {boolean} true for `specs-first` or `specs-inline`.
 */
export function isSpecFlow(flow) {
  return flow === FLOW_A || flow === FLOW_B;
}

/**
 * Why a type cannot be used in a flow: unknown, or restricted to the
 * other flow (`implementation_split` is Flow A only, `implementation` is
 * Flow B only).
 * @param {string} flow - the recorded flow.
 * @param {string} type - the candidate type.
 * @returns {string|null} the reason, or null when the type is allowed.
 */
export function typeProblem(flow, type) {
  if (!SPEC_TYPES.includes(type)) {
    return `invalid type '${type}' (expected one of ${SPEC_TYPES.join(', ')})`;
  }

  if (TYPE_FLOW[type] && TYPE_FLOW[type] !== flow) {
    return `type '${type}' is only valid in flow '${TYPE_FLOW[type]}', not '${flow}'`;
  }

  return null;
}

/**
 * Validate the ordered types of a split's drafts against a flow's shape.
 * Flow A: generation, enhancement x N, implementation_split, fold.
 * Flow B: generation, enhancement x N, implementation x N (N >= 1), fold.
 * Any other flow is always valid.
 * @param {string} flow - the recorded flow.
 * @param {string[]} types - the drafts' types, in count order.
 * @returns {string|null} the first failing reason, or null when valid.
 */
export function validateSetShape(flow, types) {
  const shape = SET_SHAPES[flow];

  if (!shape) {
    return null;
  }

  let position = 0;

  for (const [type, min, max] of shape) {
    let count = 0;

    while (position < types.length && types[position] === type && count < max) {
      position += 1;
      count += 1;
    }

    if (count < min) {
      return `expected ${type} at position ${position + 1}, got ${types[position] ?? 'nothing'}`;
    }

    if (type === 'implementation' && count === 0) {
      return 'Flow B (specs-inline) needs at least one implementation issue; '
        + 'use Flow A (specs-first) to leave implementation to a later split';
    }
  }

  if (position < types.length) {
    return `unexpected ${types[position]} at position ${position + 1}`;
  }

  return null;
}

/**
 * The "blocked by" edges a flow needs, per `ordering.md`'s "Edges per
 * flow". Each enhancement is blocked by the generation issue. In Flow B
 * each implementation is blocked by the generation issue and every
 * enhancement, and the fold by every implementation. In Flow A the
 * implementation-split replaces the implementations.
 * @param {string} flow - the recorded flow.
 * @param {{[type: string]: string[]}} idsByType - the new issue ids, keyed
 *   by type, in count order.
 * @returns {Array<{blocked: string, blocker: string}>} the edges, in a
 *   stable order. Empty for a flow with no edges.
 */
export function blockedByEdges(flow, idsByType) {
  if (!isSpecFlow(flow)) {
    return [];
  }

  const ids = (type) => idsByType[type] ?? [];
  const [generation] = ids('generation');
  const enhancements = ids('enhancement');
  const implementations = flow === FLOW_A ? ids('implementation_split') : ids('implementation');
  const edges = [];
  const add = (blocked, blockers) => {
    blockers.filter((blocker) => blocker !== undefined).forEach((blocker) => edges.push({ blocked, blocker }));
  };

  enhancements.forEach((id) => add(id, [generation]));
  implementations.forEach((id) => add(id, [generation, ...enhancements]));
  ids('fold').forEach((id) => add(id, implementations));

  return edges;
}

/**
 * The untracked sidecar manifest of a split,
 * `docs/agents/issues/<id>.split.json`: `{ flow, hub, types }`. It is
 * shared by `spec-flow-prompt` (records the flow), `spec-flow-draft`
 * (records the hub and each draft's type) and `spec-flow-link` (reads
 * everything, then deletes it). The `.` after the id keeps it out of the
 * push glob `<id>_[0-9][0-9]*_*`. Writes are atomic (temp file, then
 * rename).
 */
class SplitManifest {
  /**
   * @param {string} repoPath - the target repo's local checkout path.
   * @param {string} issueId - the parent issue's numeric id.
   */
  constructor(repoPath, issueId) {
    this._file = path.join(repoPath, ISSUES_DIR, `${issueId}.split.json`);
  }

  /**
   * @returns {string} the manifest's absolute path.
   */
  get file() {
    return this._file;
  }

  /**
   * @returns {Promise<{flow: string, hub: (string|null), types: {[key: string]: string}}|null>}
   *   the manifest, or null when the file is absent.
   * @throws {Error} with code `MALFORMED` when the file is not a valid
   *   manifest.
   */
  async read() {
    let raw;

    try {
      raw = await readFile(this._file, 'utf8');
    } catch (error) {
      if (error.code === 'ENOENT') {
        return null;
      }

      throw error;
    }

    return this._parse(raw);
  }

  /**
   * Record the flow. Changing it clears the hub and the types.
   * @param {string} flow - one of `SPEC_FLOWS`.
   * @returns {Promise<void>} resolves once written.
   * @throws {Error} with code `INVALID` for an unknown flow.
   */
  async setFlow(flow) {
    if (!SPEC_FLOWS.includes(flow)) {
      throw manifestError(`invalid flow '${flow}' (expected one of ${SPEC_FLOWS.join(', ')})`, MANIFEST_ERROR.INVALID);
    }

    const current = await this.read();

    if (current && current.flow === flow) {
      return;
    }

    await this._write({ flow, hub: null, types: {} });
  }

  /**
   * Record the hub path, validated by `SpecHubPointer`.
   * @param {string} hubPath - the repo-relative hub path.
   * @returns {Promise<void>} resolves once written.
   * @throws {Error} with code `NO_FLOW` when no spec flow is recorded, or
   *   `INVALID` when the path is not a valid hub path.
   */
  async setHub(hubPath) {
    const current = await this._requireSpecFlow();

    try {
      SpecHubPointer.format(hubPath);
    } catch (error) {
      throw manifestError(error.message, MANIFEST_ERROR.INVALID);
    }

    await this._write({ ...current, hub: hubPath });
  }

  /**
   * Record a draft's type.
   * @param {string} draftBasename - the draft's file name.
   * @param {string} type - one of `SPEC_TYPES`.
   * @returns {Promise<void>} resolves once written.
   * @throws {Error} with code `NO_FLOW` when no spec flow is recorded, or
   *   `INVALID` for an unknown type or one the flow does not allow.
   */
  async setType(draftBasename, type) {
    const current = await this._requireSpecFlow();

    const problem = typeProblem(current.flow, type);

    if (problem) {
      throw manifestError(problem, MANIFEST_ERROR.INVALID);
    }

    await this._write({ ...current, types: { ...current.types, [draftBasename]: type } });
  }

  /**
   * Delete the manifest; succeeds when it is already absent.
   * @returns {Promise<void>} resolves once the file is gone.
   */
  async delete() {
    await rm(this._file, { force: true });
  }

  /**
   * @returns {Promise<{flow: string, hub: (string|null), types: {[key: string]: string}}>}
   *   the manifest, which must record Flow A or B.
   * @throws {Error} with code `NO_FLOW` otherwise.
   */
  async _requireSpecFlow() {
    const current = await this.read();

    if (!current || !isSpecFlow(current.flow)) {
      throw manifestError(`no spec flow recorded (flow is '${current?.flow ?? 'unset'}')`, MANIFEST_ERROR.NO_FLOW);
    }

    return current;
  }

  /**
   * @param {string} raw - the file contents.
   * @returns {{flow: string, hub: (string|null), types: {[key: string]: string}}} the manifest.
   * @throws {Error} with code `MALFORMED` on bad JSON or shape.
   */
  _parse(raw) {
    let data;

    try {
      data = JSON.parse(raw);
    } catch (error) {
      throw manifestError(`malformed split manifest ${this._file}: ${error.message}`, MANIFEST_ERROR.MALFORMED);
    }

    if (data === null || typeof data !== 'object' || !SPEC_FLOWS.includes(data.flow)) {
      throw manifestError(`malformed split manifest ${this._file}: missing or unknown flow`, MANIFEST_ERROR.MALFORMED);
    }

    const types = data.types && typeof data.types === 'object' && !Array.isArray(data.types) ? data.types : {};

    return { flow: data.flow, hub: typeof data.hub === 'string' ? data.hub : null, types };
  }

  /**
   * Atomically write the manifest: a temp file, then a rename.
   * @param {{flow: string, hub: (string|null), types: {[key: string]: string}}} manifest - what to write.
   * @returns {Promise<void>} resolves once renamed into place.
   */
  async _write(manifest) {
    const temp = `${this._file}.${process.pid}.tmp`;

    await mkdir(path.dirname(this._file), { recursive: true });
    await writeFile(temp, `${JSON.stringify(manifest, null, 2)}\n`);
    await rename(temp, this._file);
  }
}

export { FLOW_A, FLOW_B, FLOW_NONE };
export default SplitManifest;
