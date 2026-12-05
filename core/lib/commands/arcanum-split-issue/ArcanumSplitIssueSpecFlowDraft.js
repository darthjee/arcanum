import { readFile, readdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import DispatchFailure from '../../utils/errors/DispatchFailure.js';
import DraftTitle from '../../utils/issue/DraftTitle.js';
import SpecCoverage from '../../utils/spec-hub/SpecCoverage.js';
import SpecDialogueMenu from '../../utils/spec-hub/SpecDialogueMenu.js';
import SpecHubMetadata from '../../utils/spec-hub/SpecHubMetadata.js';
import SpecHubPointer from '../../utils/spec-hub/SpecHubPointer.js';
import SplitManifest, {
  MANIFEST_ERROR, POINTER_COPY, SPEC_DRIVEN, isSpecDriven, isSpecFlow, typeProblem, validateSetShape
} from './SplitManifest.js';

const USAGE = 'Usage: spec_flow_draft.sh <repo_path> <id> suggest-hub "<title>" | hub <hub_path> | '
  + 'type <draft_file> <type> | stamp <draft_file> | edge <blocked_draft> <blocker_draft> | check';
const SPEC_DRIVEN_HUB_REFUSAL = 'the hub of a spec-driven split comes from the issue\'s pointer';
const ISSUES_DIR = 'docs/agents/issues';
const ID_PATTERN = /^[0-9]+$/;
const SPECS_ROOT = 'docs/agents/specs';
const EXIT_ERROR = 1;
const EXIT_INVALID = 2;

/** Raised for a usage error, so `run` can report it as exit `1`. */
class UsageError extends Error {}

/** Raised for a rejected value, so `run` can report it as `ERROR=` and exit `2`. */
class Rejected extends Error {}

/**
 * Native-only `arcanum-split-issue-spec-flow-draft` entrypoint
 * (`arcanum-split-issue/scripts/spec_flow_draft.sh`): records the spec hub
 * path and each draft's type in the split manifest, stamps the
 * `**Spec hub:**` pointer into each typed draft, and checks the set's
 * shape against the recorded flow. In the pointer-copy and spec-driven
 * modes it also stamps a draft with no type (`stamp`); a spec-driven split
 * additionally records the confirmed edges between drafts (`edge`) and
 * checks the drafts against the recorded coverage. It only touches local
 * files.
 */
class ArcanumSplitIssueSpecFlowDraft {
  /**
   * @param {import('../../context/RepoContext.js').default} repoContext -
   *   the target repo's context (provides `repoPath`).
   * @param {object} [deps] - injectable collaborators, for testing.
   * @param {{write: (chunk: string) => boolean}} [deps.stderr] - where the
   *   error lines go.
   */
  constructor(repoContext, { stderr = process.stderr } = {}) {
    this._repoContext = repoContext;
    this._stderr = stderr;
  }

  /**
   * @param {string} issueId - the parent issue's numeric id.
   * @param {string} [subcommand] - `suggest-hub`, `hub`, `type`, `stamp`,
   *   `edge` or `check`.
   * @param {...string} args - the subcommand's arguments.
   * @returns {Promise<string>} the `KEY=value` lines (exit `0`).
   * @throws {DispatchFailure} with the stdout lines and exit code `1`
   *   (usage, missing state or I/O error) or `2` (a rejected value, or a
   *   set that fails `check`).
   */
  async run(issueId, subcommand, ...args) {
    let stdout;

    try {
      stdout = await this._dispatch(issueId, subcommand, args);
    } catch (error) {
      throw this._failure(error);
    }

    return stdout;
  }

  /**
   * @param {Error} error - what the subcommand threw.
   * @returns {DispatchFailure} the failure to throw, after writing any
   *   stderr line.
   */
  _failure(error) {
    if (error instanceof DispatchFailure) {
      return error;
    }

    if (error instanceof Rejected) {
      return new DispatchFailure(`ERROR=${SpecDialogueMenu.clean(error.message)}\n`, EXIT_INVALID);
    }

    const message = error instanceof UsageError ? `${error.message}\n${USAGE}` : error.message;

    this._stderr.write(`Error: ${SpecDialogueMenu.clean(message)}\n`);

    return new DispatchFailure('', EXIT_ERROR);
  }

  /**
   * @param {string} issueId - the parent issue's numeric id.
   * @param {string} subcommand - the subcommand.
   * @param {string[]} args - its arguments.
   * @returns {Promise<string>} the stdout lines.
   */
  async _dispatch(issueId, subcommand, args) {
    if (!this._repoContext.repoPath || !ID_PATTERN.test(issueId ?? '')) {
      throw new UsageError('<repo_path> and a numeric <id> are required');
    }

    const manifest = new SplitManifest(this._repoContext.repoPath, issueId);
    const handlers = {
      'suggest-hub': () => this._suggestHub(manifest, args),
      hub: () => this._hub(manifest, args),
      type: () => this._type(manifest, issueId, args),
      stamp: () => this._stampOnly(manifest, issueId, args),
      edge: () => this._edge(manifest, issueId, args),
      check: () => this._check(manifest, issueId, args)
    };

    if (!Object.hasOwn(handlers, subcommand ?? '')) {
      throw new UsageError(`unknown subcommand '${subcommand ?? ''}'`);
    }

    return handlers[subcommand]();
  }

  /**
   * `suggest-hub "<title>"`: the kebab-cased topic's hub path. Writes nothing.
   * @param {SplitManifest} manifest - the split manifest.
   * @param {string[]} args - `[title]`.
   * @returns {Promise<string>} the `HUB=` line.
   * @throws {UsageError} without a title.
   * @throws {Rejected} when the title has no `[a-z0-9]` character, or the
   *   split is spec-driven.
   */
  async _suggestHub(manifest, args) {
    if (args.length !== 1) {
      throw new UsageError('suggest-hub takes exactly one argument, the parent title');
    }

    await this._refuseSpecDriven(manifest);

    const topic = args[0].toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');

    if (topic === '') {
      throw new Rejected('the title has no letter or digit to build a topic from');
    }

    return `HUB=${SPECS_ROOT}/${topic}/specs.md\n`;
  }

  /**
   * `hub <path>`: validates and records the hub path.
   * @param {SplitManifest} manifest - the split manifest.
   * @param {string[]} args - `[hub_path]`.
   * @returns {Promise<string>} the `HUB=` line.
   * @throws {UsageError} without exactly one path.
   * @throws {Rejected} for a path `SpecHubPointer` rejects, or when the
   *   split is spec-driven.
   */
  async _hub(manifest, args) {
    if (args.length !== 1) {
      throw new UsageError('hub takes exactly one argument, the hub path');
    }

    await this._refuseSpecDriven(manifest);

    await this._mapManifestError(() => manifest.setHub(args[0]));

    return `HUB=${args[0]}\n`;
  }

  /**
   * `type <draft_file> <type>`: records the type and stamps the pointer.
   * @param {SplitManifest} manifest - the split manifest.
   * @param {string} issueId - the parent issue's numeric id.
   * @param {string[]} args - `[draft_file, type]`.
   * @returns {Promise<string>} the `TYPE=` line.
   * @throws {UsageError} without exactly two arguments, or when no spec
   *   flow or hub is recorded.
   * @throws {Rejected} for a bad draft path, a type the flow does not
   *   allow, or a different pointer already in the draft.
   */
  async _type(manifest, issueId, args) {
    if (args.length !== 2) {
      throw new UsageError('type takes exactly two arguments, the draft file and the type');
    }

    const [draftFile, type] = args;
    const recorded = await this._requireHub(manifest);
    const problem = typeProblem(recorded.flow, type, recorded.mode);

    if (problem) {
      throw new Rejected(problem);
    }

    const file = this._draftPath(issueId, draftFile);

    await this._stamp(file, recorded.hub);
    await this._mapManifestError(() => manifest.setType(path.basename(file), type));

    return `TYPE=${type}\n`;
  }

  /**
   * @param {SplitManifest} manifest - the split manifest.
   * @returns {Promise<void>} resolves unless the split is spec-driven.
   * @throws {Rejected} when it is: the hub comes from the pointer.
   */
  async _refuseSpecDriven(manifest) {
    if (isSpecDriven(await manifest.read())) {
      throw new Rejected(SPEC_DRIVEN_HUB_REFUSAL);
    }
  }

  /**
   * `stamp <draft_file>`: stamps the recorded hub pointer on a draft, with
   * no type. For the pointer-copy and spec-driven modes.
   * @param {SplitManifest} manifest - the split manifest.
   * @param {string} issueId - the parent issue's numeric id.
   * @param {string[]} args - `[draft_file]`.
   * @returns {Promise<string>} the `STAMPED=` line.
   * @throws {UsageError} without exactly one argument, or when no
   *   pointer-copy or spec-driven mode and hub are recorded.
   * @throws {Rejected} for a bad draft path, or a different pointer already
   *   in the draft.
   */
  async _stampOnly(manifest, issueId, args) {
    if (args.length !== 1) {
      throw new UsageError('stamp takes exactly one argument, the draft file');
    }

    const recorded = await manifest.read();

    if (!recorded || ![POINTER_COPY, SPEC_DRIVEN].includes(recorded.mode)) {
      throw new UsageError(`no pointer-copy or spec-driven mode recorded (mode is '${recorded?.mode ?? 'unset'}')`);
    }

    if (!recorded.hub) {
      throw new UsageError('no spec hub recorded: the issue has no valid spec hub pointer');
    }

    const file = this._draftPath(issueId, args[0]);

    await this._stamp(file, recorded.hub);

    return `STAMPED=${path.relative(this._repoContext.repoPath, file)}\n`;
  }

  /**
   * `edge <blocked_draft> <blocker_draft>`: records a confirmed "blocked
   * by" edge between two typed drafts of a spec-driven split.
   * @param {SplitManifest} manifest - the split manifest.
   * @param {string} issueId - the parent issue's numeric id.
   * @param {string[]} args - `[blocked_draft, blocker_draft]`.
   * @returns {Promise<string>} the `EDGE=` line.
   * @throws {UsageError} without exactly two arguments, or outside a
   *   spec-driven split.
   * @throws {Rejected} for a draft with no recorded type, a self-edge or a cycle.
   */
  async _edge(manifest, issueId, args) {
    if (args.length !== 2) {
      throw new UsageError('edge takes exactly two arguments, the blocked draft and the blocker draft');
    }

    const recorded = await manifest.read();

    if (!isSpecDriven(recorded)) {
      throw new UsageError(`no spec-driven split recorded (mode is '${recorded?.mode ?? 'unset'}')`);
    }

    const [blocked, blocker] = args.map((arg) => path.basename(this._draftPath(issueId, arg)));
    const unknown = [blocked, blocker].find((name) => recorded.types[name] === undefined);

    if (unknown) {
      throw new Rejected(`draft ${unknown} has no type recorded`);
    }

    await this._mapManifestError(() => manifest.addEdge(blocked, blocker));

    return `EDGE=${blocked}:${blocker}\n`;
  }

  /**
   * @param {SplitManifest} manifest - the split manifest.
   * @returns {Promise<{flow: string, hub: string, types: object}>} the
   *   manifest, which must record Flow A or B, or the spec-driven mode,
   *   and a hub.
   * @throws {UsageError} otherwise.
   */
  async _requireHub(manifest) {
    const recorded = await manifest.read();

    if (!recorded || !(isSpecFlow(recorded.flow) || isSpecDriven(recorded))) {
      throw new UsageError(`no spec flow recorded (flow is '${recorded?.flow ?? 'unset'}')`);
    }

    if (!recorded.hub) {
      throw new UsageError('no spec hub recorded: run the hub subcommand first');
    }

    return recorded;
  }

  /**
   * Resolves a draft argument inside `docs/agents/issues/` and checks it
   * names a draft of this issue (`<id>_NN_*`).
   * @param {string} issueId - the parent issue's numeric id.
   * @param {string} draftFile - a bare name, a `docs/agents/issues/...`
   *   path, or an absolute path.
   * @returns {string} the draft's absolute path.
   * @throws {Rejected} when it escapes the folder or is not a draft.
   */
  _draftPath(issueId, draftFile) {
    const issuesDir = path.join(this._repoContext.repoPath, ISSUES_DIR);
    const resolved = path.isAbsolute(draftFile)
      ? path.normalize(draftFile)
      : path.resolve(draftFile.startsWith(`${ISSUES_DIR}/`) ? this._repoContext.repoPath : issuesDir, draftFile);
    const relative = path.relative(issuesDir, resolved);

    if (relative === '' || relative.startsWith('..') || path.isAbsolute(relative) || relative.includes(path.sep)) {
      throw new Rejected(`'${draftFile}' is not directly inside ${ISSUES_DIR}/`);
    }

    if (!new RegExp(`^${issueId}_[0-9]{2}.*_.*$`).test(relative)) {
      throw new Rejected(`'${relative}' is not a sub-issue draft of #${issueId} (${issueId}_NN_*)`);
    }

    return resolved;
  }

  /**
   * Ensures the pointer of `hub` is in the draft, at the canonical spot.
   * Idempotent for an identical pointer.
   * @param {string} file - the draft's absolute path.
   * @param {string} hub - the recorded hub path.
   * @returns {Promise<void>} resolves once the draft is stamped.
   * @throws {UsageError} when the draft cannot be read.
   * @throws {Rejected} when the draft already carries a different pointer.
   */
  async _stamp(file, hub) {
    let body;

    try {
      body = await readFile(file, 'utf8');
    } catch {
      throw new UsageError(`draft not found: ${path.relative(this._repoContext.repoPath, file)}`);
    }

    const { match } = SpecHubPointer.parse(body);

    if (match) {
      if (match.valid && match.hub === hub) {
        return;
      }

      throw new Rejected(
        `the draft already has a different spec hub pointer (${match.hub ?? match.reason}); expected ${hub}`
      );
    }

    await writeFile(file, SpecHubPointer.insert(body, SpecHubPointer.format(hub)));
  }

  /**
   * `check`: validates the drafts against the recorded flow.
   * @param {SplitManifest} manifest - the split manifest.
   * @param {string} issueId - the parent issue's numeric id.
   * @param {string[]} args - none expected.
   * @returns {Promise<string>} `STATUS=ok` (exit `0`).
   * @throws {UsageError} on extra arguments.
   * @throws {DispatchFailure} with `STATUS=invalid` and a `REASON=` (exit `2`).
   */
  async _check(manifest, issueId, args) {
    if (args.length !== 0) {
      throw new UsageError('check takes no arguments');
    }

    const recorded = await manifest.read();

    if (!recorded || !(isSpecFlow(recorded.flow) || isSpecDriven(recorded))) {
      return 'STATUS=ok\n';
    }

    const reason = await this._violation(recorded, issueId);

    if (reason) {
      throw new DispatchFailure(`STATUS=invalid\nREASON=${SpecDialogueMenu.clean(reason)}\n`, EXIT_INVALID);
    }

    return 'STATUS=ok\n';
  }

  /**
   * @param {object} recorded - the manifest.
   * @param {string} issueId - the parent issue's numeric id.
   * @returns {Promise<string|null>} the first violation, or null.
   */
  async _violation(recorded, issueId) {
    const { flow, types, mode } = recorded;
    const drafts = await this._drafts(issueId);
    const untyped = drafts.find((name) => types[name] === undefined);

    if (untyped) {
      return `draft ${untyped} has no type recorded`;
    }

    const missing = Object.keys(types).find((name) => !drafts.includes(name));

    if (missing) {
      return `type recorded for ${missing}, but no such draft exists`;
    }

    const shape = validateSetShape(flow, drafts.map((name) => types[name]), mode);

    return shape ?? (isSpecDriven(recorded) ? this._specDrivenViolation(recorded, drafts, issueId) : null);
  }

  /**
   * The spec-driven rules past the set's shape: every recorded edge names
   * existing drafts, every covered title is a draft's title, and no
   * fold-map unit is left uncovered.
   * @param {{edges: Array<{blocked: string, blocker: string}>, coverage: object, hub: (string|null)}} recorded -
   *   the spec-driven manifest.
   * @param {string[]} drafts - the draft basenames.
   * @param {string} issueId - the parent issue's numeric id.
   * @returns {Promise<string|null>} the first violation, or null.
   */
  async _specDrivenViolation(recorded, drafts, issueId) {
    const { edges, coverage, hub } = recorded;

    const missing = edges.flatMap(({ blocked, blocker }) => [blocked, blocker]).find((name) => !drafts.includes(name));

    if (missing) {
      return `an edge names ${missing}, but no such draft exists`;
    }

    const titles = new Set(await Promise.all(drafts.map((name) => this._title(issueId, name))));
    const stray = Object.entries(coverage).find(([, { title }]) => title !== undefined && !titles.has(title));

    if (stray) {
      return `the coverage of ${stray[0]} names '${stray[1].title}', which is no draft's title`;
    }

    return this._coverageViolation(hub, coverage);
  }

  /**
   * @param {string} hub - the recorded hub path.
   * @param {object} coverage - the recorded coverage.
   * @returns {Promise<string|null>} the gaps as a violation, or null.
   */
  async _coverageViolation(hub, coverage) {
    if (!hub) {
      return 'no spec hub recorded: the issue has no valid spec hub pointer';
    }

    let text;

    try {
      text = await readFile(path.join(this._repoContext.repoPath, hub), 'utf8');
    } catch {
      return `the recorded hub ${hub} cannot be read`;
    }

    const units = SpecHubMetadata.parse(text).foldMap.filter(({ drop }) => !drop).map(({ unit }) => unit);
    const gaps = SpecCoverage.gaps(units, coverage);

    return gaps.length > 0 ? `fold-map units neither covered nor waived: ${gaps.join(', ')}` : null;
  }

  /**
   * @param {string} issueId - the parent issue's numeric id.
   * @param {string} name - the draft's basename.
   * @returns {Promise<string>} the draft's title.
   */
  async _title(issueId, name) {
    return DraftTitle.of(await readFile(path.join(this._repoContext.repoPath, ISSUES_DIR, name), 'utf8'));
  }

  /**
   * The drafts matching the push glob `<id>_[0-9][0-9]*_*`, sorted the
   * way `ArcanumSplitIssuePushSubIssues` sorts them.
   * @param {string} issueId - the parent issue's numeric id.
   * @returns {Promise<string[]>} the draft basenames, in count order.
   */
  async _drafts(issueId) {
    let entries;

    try {
      entries = await readdir(path.join(this._repoContext.repoPath, ISSUES_DIR));
    } catch {
      return [];
    }

    const pattern = new RegExp(`^${issueId}_[0-9]{2}.*_.*$`);

    return entries.filter((name) => pattern.test(name)).sort();
  }

  /**
   * Runs a manifest write, turning its errors into the command's own.
   * @param {() => Promise<void>} action - the write.
   * @returns {Promise<void>} resolves once written.
   * @throws {UsageError} for `NO_FLOW`.
   * @throws {Rejected} for `INVALID`.
   */
  async _mapManifestError(action) {
    try {
      await action();
    } catch (error) {
      if (error.code === MANIFEST_ERROR.NO_FLOW) {
        throw new UsageError(error.message);
      }

      if (error.code === MANIFEST_ERROR.INVALID) {
        throw new Rejected(error.message);
      }

      throw error;
    }
  }
}

export default ArcanumSplitIssueSpecFlowDraft;
