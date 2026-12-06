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

/** The `mode` of a normal split of a pointer-carrying issue. */
export const POINTER_COPY = 'pointer_copy';

/** The `mode` of a spec-driven implementation split. */
export const SPEC_DRIVEN = 'spec_driven';

/** Every value `mode` may hold, besides `null`. */
const MODES = Object.freeze([POINTER_COPY, SPEC_DRIVEN]);

/** The refusal of every type but `implementation` in a spec-driven split. */
export const SPEC_DRIVEN_TYPE_REFUSAL = 'a spec-driven split creates implementation issues only; '
  + 'a new spec cycle needs a new epic';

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
 * Whether a manifest records a spec-driven implementation split.
 * @param {{mode?: (string|null)}|null|undefined} manifest - the manifest.
 * @returns {boolean} true when its `mode` is `spec_driven`.
 */
export function isSpecDriven(manifest) {
  return manifest?.mode === SPEC_DRIVEN;
}

/**
 * Why a type cannot be used in a flow: unknown, or restricted to the
 * other flow (`implementation_split` is Flow A only, `implementation` is
 * Flow B only). In a spec-driven split only `implementation` is allowed.
 * @param {string} flow - the recorded flow.
 * @param {string} type - the candidate type.
 * @param {string|null} [mode] - the recorded mode.
 * @returns {string|null} the reason, or null when the type is allowed.
 */
export function typeProblem(flow, type, mode = null) {
  if (!SPEC_TYPES.includes(type)) {
    return `invalid type '${type}' (expected one of ${SPEC_TYPES.join(', ')})`;
  }

  if (mode === SPEC_DRIVEN) {
    return type === 'implementation' ? null : SPEC_DRIVEN_TYPE_REFUSAL;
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
 * A spec-driven split needs at least one draft, all `implementation`.
 * Any other flow is always valid.
 * @param {string} flow - the recorded flow.
 * @param {string[]} types - the drafts' types, in count order.
 * @param {string|null} [mode] - the recorded mode.
 * @returns {string|null} the first failing reason, or null when valid.
 */
export function validateSetShape(flow, types, mode = null) {
  if (mode === SPEC_DRIVEN) {
    return specDrivenShapeProblem(types);
  }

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
 * @param {string[]} types - the drafts' types, in count order.
 * @returns {string|null} why the set is not a valid spec-driven one.
 */
function specDrivenShapeProblem(types) {
  if (types.length === 0) {
    return 'a spec-driven split needs at least one implementation draft';
  }

  const other = types.findIndex((type) => type !== 'implementation');

  return other === -1 ? null : `expected implementation at position ${other + 1}, got ${types[other]}`;
}

/**
 * The "blocked by" edges a flow needs, per "Edges per flow" in
 * `docs/agents/architecture/spec-pipeline.md#blocked-by-ordering`. Each
 * enhancement is blocked by the generation issue. In Flow B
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
 * The recorded edges of a spec-driven split, mapped from draft names to
 * new issue ids. An edge with an unmapped draft is dropped.
 * @param {{edges?: Array<{blocked: string, blocker: string}>}} manifest - the manifest.
 * @param {{[draft: string]: string}} idByDraft - the new issue id of each draft.
 * @returns {Array<{blocked: string, blocker: string}>} the edges, in recorded order.
 */
export function specDrivenEdges(manifest, idByDraft) {
  return (manifest?.edges ?? [])
    .filter(({ blocked, blocker }) => idByDraft[blocked] !== undefined && idByDraft[blocker] !== undefined)
    .map(({ blocked, blocker }) => ({ blocked: idByDraft[blocked], blocker: idByDraft[blocker] }));
}

/**
 * Whether `from` reaches `target` by following the edges from a blocked
 * draft to its blockers.
 * @param {Array<{blocked: string, blocker: string}>} edges - the recorded edges.
 * @param {string} from - where to start.
 * @param {string} target - what to look for.
 * @returns {boolean} true when `target` is reachable.
 */
function reaches(edges, from, target) {
  const seen = new Set();
  const stack = [from];

  while (stack.length > 0) {
    const node = stack.pop();

    if (node === target) {
      return true;
    }

    if (!seen.has(node)) {
      seen.add(node);
      edges.filter(({ blocked }) => blocked === node).forEach(({ blocker }) => stack.push(blocker));
    }
  }

  return false;
}

/**
 * The untracked sidecar manifest of a split,
 * `docs/agents/issues/<id>.split.json`: `{ flow, hub, types }`, plus
 * `mode`, `coverage` and `edges` for the pointer-copy and spec-driven
 * modes. It is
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
   * @returns {Promise<object|null>} the manifest (`{flow, hub, types,
   *   mode, coverage, edges}`, the last three defaulting to `null`, `{}`
   *   and `[]`), or null when the file is absent.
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

    if (current && current.flow === flow && current.mode === null) {
      return;
    }

    await this._write({ flow, hub: null, types: {} });
  }

  /**
   * Record the mode of a split that is implicitly Flow C: a fresh
   * `{flow: 'none', mode, hub, types: {}, coverage: {}, edges: []}`. A
   * second call with the same mode and hub changes nothing, so a resumed
   * split keeps its drafts' types, coverage and edges.
   * @param {string} mode - `pointer_copy` or `spec_driven`.
   * @param {(string|null)} hubPath - the repo-relative hub path, or
   *   `null` when the issue's pointer is present but invalid (the gate
   *   then reports it).
   * @returns {Promise<void>} resolves once written.
   * @throws {Error} with code `INVALID` for an unknown mode or invalid hub.
   */
  async setMode(mode, hubPath) {
    if (!MODES.includes(mode)) {
      throw manifestError(`invalid mode '${mode}' (expected one of ${MODES.join(', ')})`, MANIFEST_ERROR.INVALID);
    }

    try {
      if (hubPath !== null) {
        SpecHubPointer.format(hubPath);
      }
    } catch (error) {
      throw manifestError(error.message, MANIFEST_ERROR.INVALID);
    }

    const current = await this.read();

    if (current && current.mode === mode && current.hub === hubPath) {
      return;
    }

    await this._write({ flow: FLOW_NONE, mode, hub: hubPath, types: {}, coverage: {}, edges: [] });
  }

  /**
   * Record the hub path, validated by `SpecHubPointer`.
   * @param {string} hubPath - the repo-relative hub path.
   * @returns {Promise<void>} resolves once written.
   * @throws {Error} with code `NO_FLOW` when no spec flow or spec-driven
   *   mode is recorded, or `INVALID` when the path is not a valid hub path.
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
   * @throws {Error} with code `NO_FLOW` when no spec flow or spec-driven
   *   mode is recorded, or `INVALID` for an unknown type or one the flow
   *   or mode does not allow.
   */
  async setType(draftBasename, type) {
    const current = await this._requireSpecFlow();

    const problem = typeProblem(current.flow, type, current.mode);

    if (problem) {
      throw manifestError(problem, MANIFEST_ERROR.INVALID);
    }

    await this._write({ ...current, types: { ...current.types, [draftBasename]: type } });
  }

  /**
   * Record that a fold-map unit is covered by a draft title, or waived.
   * @param {string} unit - the raw first cell of a fold-map row.
   * @param {{title: string}|{waived: string}} entry - the mapping.
   * @returns {Promise<void>} resolves once written.
   * @throws {Error} with code `NO_FLOW` outside a spec-driven split, or
   *   `INVALID` for an empty unit or an entry that is not exactly a
   *   non-empty `title` or `waived`.
   */
  async setCoverage(unit, entry) {
    const current = await this._requireSpecDriven();
    const key = Object.keys(entry ?? {});
    const value = entry?.[key[0]];

    if (typeof unit !== 'string' || unit.trim() === '' || key.length !== 1
      || !['title', 'waived'].includes(key[0]) || typeof value !== 'string' || value.trim() === '') {
      throw manifestError('invalid coverage entry', MANIFEST_ERROR.INVALID);
    }

    await this._write({ ...current, coverage: { ...current.coverage, [unit]: { [key[0]]: value } } });
  }

  /**
   * Forget the coverage of a unit; a unit with none is left alone.
   * @param {string} unit - the raw first cell of a fold-map row.
   * @returns {Promise<void>} resolves once written.
   * @throws {Error} with code `NO_FLOW` outside a spec-driven split.
   */
  async clearCoverage(unit) {
    const current = await this._requireSpecDriven();
    const { [unit]: removed, ...coverage } = current.coverage;

    if (removed !== undefined) {
      await this._write({ ...current, coverage });
    }
  }

  /**
   * Record a confirmed "blocked by" edge between two drafts. A duplicate
   * is ignored.
   * @param {string} blocked - the blocked draft's file name.
   * @param {string} blocker - the blocking draft's file name.
   * @returns {Promise<void>} resolves once written.
   * @throws {Error} with code `NO_FLOW` outside a spec-driven split, or
   *   `INVALID` for a self-edge or an edge that closes a cycle.
   */
  async addEdge(blocked, blocker) {
    const current = await this._requireSpecDriven();

    if (blocked === blocker) {
      throw manifestError(`a draft cannot block itself (${blocked})`, MANIFEST_ERROR.INVALID);
    }

    if (current.edges.some((edge) => edge.blocked === blocked && edge.blocker === blocker)) {
      return;
    }

    if (reaches(current.edges, blocker, blocked)) {
      throw manifestError(`${blocked} blocked by ${blocker} would create a cycle`, MANIFEST_ERROR.INVALID);
    }

    await this._write({ ...current, edges: [...current.edges, { blocked, blocker }] });
  }

  /**
   * Delete the manifest; succeeds when it is already absent.
   * @returns {Promise<void>} resolves once the file is gone.
   */
  async delete() {
    await rm(this._file, { force: true });
  }

  /**
   * @returns {Promise<object>} the manifest, which must record Flow A or
   *   B, or a spec-driven mode.
   * @throws {Error} with code `NO_FLOW` otherwise.
   */
  async _requireSpecFlow() {
    const current = await this.read();

    if (!current || !(isSpecFlow(current.flow) || isSpecDriven(current))) {
      throw manifestError(`no spec flow recorded (flow is '${current?.flow ?? 'unset'}')`, MANIFEST_ERROR.NO_FLOW);
    }

    return current;
  }

  /**
   * @returns {Promise<object>} the manifest, which must record the
   *   spec-driven mode.
   * @throws {Error} with code `NO_FLOW` otherwise.
   */
  async _requireSpecDriven() {
    const current = await this.read();

    if (!isSpecDriven(current)) {
      throw manifestError(`no spec-driven split recorded (mode is '${current?.mode ?? 'unset'}')`, MANIFEST_ERROR.NO_FLOW);
    }

    return current;
  }

  /**
   * @param {string} raw - the file contents.
   * @returns {object} the manifest, with `mode`, `coverage` and `edges` defaulted.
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

    const mode = data.mode ?? null;

    if (mode !== null && (!MODES.includes(mode) || data.flow !== FLOW_NONE)) {
      throw manifestError(`malformed split manifest ${this._file}: bad mode`, MANIFEST_ERROR.MALFORMED);
    }

    const types = data.types && typeof data.types === 'object' && !Array.isArray(data.types) ? data.types : {};
    const coverage = this._coverage(data.coverage);
    const edges = this._edges(data.edges);

    return { flow: data.flow, mode, hub: typeof data.hub === 'string' ? data.hub : null, types, coverage, edges };
  }

  /**
   * @param {unknown} value - the raw `coverage`.
   * @returns {{[unit: string]: object}} the coverage, `{}` when absent.
   * @throws {Error} with code `MALFORMED` when it is not an object of objects.
   */
  _coverage(value) {
    if (value === undefined || value === null) {
      return {};
    }

    if (typeof value !== 'object' || Array.isArray(value)
      || Object.values(value).some((entry) => entry === null || typeof entry !== 'object' || Array.isArray(entry))) {
      throw manifestError(`malformed split manifest ${this._file}: bad coverage`, MANIFEST_ERROR.MALFORMED);
    }

    return value;
  }

  /**
   * @param {unknown} value - the raw `edges`.
   * @returns {Array<{blocked: string, blocker: string}>} the edges, `[]` when absent.
   * @throws {Error} with code `MALFORMED` when it is not a list of edges.
   */
  _edges(value) {
    if (value === undefined || value === null) {
      return [];
    }

    if (!Array.isArray(value) || value.some((edge) => (
      edge === null || typeof edge !== 'object'
      || typeof edge.blocked !== 'string' || typeof edge.blocker !== 'string'
    ))) {
      throw manifestError(`malformed split manifest ${this._file}: bad edges`, MANIFEST_ERROR.MALFORMED);
    }

    return value;
  }

  /**
   * Atomically write the manifest: a temp file, then a rename.
   * Fields the manifest does not use (no mode, no coverage, no edges) are
   * left out, so a Flow A/B/C manifest keeps its original shape.
   * @param {object} manifest - what to write.
   * @returns {Promise<void>} resolves once renamed into place.
   */
  async _write(manifest) {
    const { mode, coverage = {}, edges = [], ...base } = manifest;
    const ordered = mode ? { flow: base.flow, mode, hub: base.hub, types: base.types, coverage, edges } : base;
    const temp = `${this._file}.${process.pid}.tmp`;

    await mkdir(path.dirname(this._file), { recursive: true });
    await writeFile(temp, `${JSON.stringify(ordered, null, 2)}\n`);
    await rename(temp, this._file);
  }
}

export { FLOW_A, FLOW_B, FLOW_NONE };
export default SplitManifest;
