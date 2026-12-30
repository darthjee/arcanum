import { readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import DispatchFailure from '../../utils/errors/DispatchFailure.js';
import DraftTitle from '../../utils/issue/DraftTitle.js';
import SpecCoverage from '../../utils/spec-hub/SpecCoverage.js';
import SpecDialogueMenu from '../../utils/spec-hub/SpecDialogueMenu.js';
import SpecHubMetadata from '../../utils/spec-hub/SpecHubMetadata.js';
import SpecPushGuard from '../../utils/spec-hub/SpecPushGuard.js';
import SplitManifest, { MANIFEST_ERROR, isSpecDriven } from './SplitManifest.js';
import IssueClientFactory from '../../utils/github/IssueClientFactory.js';

const USAGE = 'Usage: spec_coverage.sh <repo_path> <id> units | cover <unit> <title> | waive <unit> <reason> | '
  + 'uncover <unit> | check | table <parent_draft_file> | resolve <draft_file>:<new_issue_id>...';
const ISSUES_DIR = 'docs/agents/issues';
const ID_PATTERN = /^[0-9]+$/;
const EXIT_FAILED = 1;
const EXIT_REFUSED = 2;

/** Raised for a usage error or a refused value, so `run` reports it as `ERROR=` and exit `2`. */
class Refused extends Error {}

/** Raised by `check` and `table` for uncovered units, so `run` reports it as `STATUS=gaps`. */
class Gaps extends Error {
  /**
   * @param {string[]} gaps - the uncovered units.
   */
  constructor(gaps) {
    super('uncovered fold-map units');
    this.gaps = gaps;
  }
}

/**
 * Native-only `arcanum-split-issue-spec-coverage` entrypoint
 * (`arcanum-split-issue/scripts/spec_coverage.sh`): the coverage
 * bookkeeping of a spec-driven split
 * (`docs/agents/architecture/spec-pipeline.md#coverage`). Every non-`drop`
 * row of the hub's `## Fold map` is a unit, and each must be covered by a
 * proposed implementation issue or waived with a reason.
 *
 * - `units` lists the units (and the `drop` rows, for context).
 * - `cover`, `waive` and `uncover` record the mapping in the split manifest.
 * - `check` reports the gaps.
 * - `table` writes the `## Coverage` section into the parent's draft.
 * - `resolve` swaps the titles for the new issue numbers in the live
 *   parent's section, best-effort, after the push.
 */
class ArcanumSplitIssueSpecCoverage {
  /**
   * @param {import('../../context/RepoContext.js').default} repoContext -
   *   the target repo's context (provides `repoPath`).
   * @param {object} [deps] - injectable collaborators, for testing.
   * @param {IssueClientFactory} [deps.issueClientFactory] - the issue
   *   client provider.
   */
  constructor(repoContext, { issueClientFactory = new IssueClientFactory() } = {}) {
    this._repoContext = repoContext;
    this._issueClientFactory = issueClientFactory;
  }

  /**
   * @param {string} issueId - the parent issue's numeric id.
   * @param {string} [subcommand] - the subcommand.
   * @param {...string} args - its arguments.
   * @returns {Promise<string>} the `KEY=value` lines (exit `0`).
   * @throws {DispatchFailure} `ERROR=` and exit `2` for a usage error or a
   *   refused value, `STATUS=gaps` and `GAP=` lines with exit `2`, or
   *   `STATUS=failed` and `ERROR=` with exit `1` for any other failure.
   *   `resolve` never throws once it has started: it prints
   *   `STATUS=failed` with exit `0`.
   */
  async run(issueId, subcommand, ...args) {
    try {
      return await this._dispatch(issueId, subcommand, args);
    } catch (error) {
      throw this._failure(error);
    }
  }

  /**
   * @param {Error} error - what the subcommand threw.
   * @returns {DispatchFailure} the failure to throw.
   */
  _failure(error) {
    if (error instanceof DispatchFailure) {
      return error;
    }

    if (error instanceof Gaps) {
      return new DispatchFailure(
        `STATUS=gaps\n${error.gaps.map((gap) => `GAP=${SpecDialogueMenu.clean(gap)}\n`).join('')}`,
        EXIT_REFUSED
      );
    }

    const message = SpecDialogueMenu.clean(error.message);

    return error instanceof Refused
      ? new DispatchFailure(`ERROR=${message}\n`, EXIT_REFUSED)
      : new DispatchFailure(`STATUS=failed\nERROR=${message}\n`, EXIT_FAILED);
  }

  /**
   * @param {string} issueId - the parent issue's numeric id.
   * @param {string} subcommand - the subcommand.
   * @param {string[]} args - its arguments.
   * @returns {Promise<string>} the stdout lines.
   */
  async _dispatch(issueId, subcommand, args) {
    if (!this._repoContext.repoPath || !ID_PATTERN.test(issueId ?? '')) {
      throw new Refused(`<repo_path> and a numeric <id> are required\n${USAGE}`);
    }

    const manifest = new SplitManifest(this._repoContext.repoPath, issueId);
    const handlers = {
      units: () => this._units(manifest, args),
      cover: () => this._record(manifest, args, 'cover'),
      waive: () => this._record(manifest, args, 'waive'),
      uncover: () => this._record(manifest, args, 'uncover'),
      check: () => this._check(manifest, args),
      table: () => this._table(manifest, issueId, args),
      resolve: () => this._resolve(issueId, args)
    };

    if (!Object.hasOwn(handlers, subcommand ?? '')) {
      throw new Refused(`unknown subcommand '${subcommand ?? ''}'\n${USAGE}`);
    }

    return handlers[subcommand]();
  }

  /**
   * @param {SplitManifest} manifest - the split manifest.
   * @returns {Promise<{recorded: object, foldMap: Array<{unit: string, drop: boolean}>, units: string[]}>}
   *   the spec-driven manifest and the recorded hub's fold map.
   * @throws {Refused} without a spec-driven manifest that records a hub.
   */
  async _context(manifest) {
    const recorded = await manifest.read();

    if (!isSpecDriven(recorded) || !recorded.hub) {
      throw new Refused('no spec-driven split with a hub is recorded: run spec-split-mode detect first');
    }

    const text = await readFile(path.join(this._repoContext.repoPath, recorded.hub), 'utf8');
    const { foldMap } = SpecHubMetadata.parse(text);

    return { recorded, foldMap, units: foldMap.filter(({ drop }) => !drop).map(({ unit }) => unit) };
  }

  /**
   * `units`: the non-`drop` rows, then the `drop` rows for context.
   * @param {SplitManifest} manifest - the split manifest.
   * @param {string[]} args - none expected.
   * @returns {Promise<string>} the `UNIT=` and `DROP=` lines.
   */
  async _units(manifest, args) {
    this._noArgs('units', args);

    const { foldMap } = await this._context(manifest);
    const rows = (drop, key) => foldMap
      .filter((row) => row.drop === drop)
      .map(({ unit }) => `${key}=${SpecDialogueMenu.clean(unit)}\n`);

    return [...rows(false, 'UNIT'), ...rows(true, 'DROP')].join('');
  }

  /**
   * `cover`, `waive` and `uncover`: record or clear a mapping.
   * @param {SplitManifest} manifest - the split manifest.
   * @param {string[]} args - the subcommand's arguments.
   * @param {('cover'|'waive'|'uncover')} action - what to record.
   * @returns {Promise<string>} `STATUS=ok`.
   * @throws {Refused} for an unknown unit, a blank or unsafe value.
   */
  async _record(manifest, args, action) {
    const expected = action === 'uncover' ? 1 : 2;

    if (args.length !== expected) {
      throw new Refused(`${action} takes ${expected} argument${expected === 1 ? '' : 's'}\n${USAGE}`);
    }

    const [unit, value] = args;
    const { units } = await this._context(manifest);

    if (!units.includes(unit.trim())) {
      throw new Refused(`unknown unit '${unit}': it is not a non-drop row of the hub's Fold map`);
    }

    if (action === 'uncover') {
      await this._mapManifestError(() => manifest.clearCoverage(unit.trim()));

      return 'STATUS=ok\n';
    }

    const problem = SpecCoverage.cellProblem(action === 'cover' ? 'the title' : 'the waive reason', value);

    if (problem) {
      throw new Refused(problem);
    }

    const entry = action === 'cover' ? { title: value.trim() } : { waived: value.trim() };

    await this._mapManifestError(() => manifest.setCoverage(unit.trim(), entry));

    return 'STATUS=ok\n';
  }

  /**
   * `check`: the units neither covered nor waived.
   * @param {SplitManifest} manifest - the split manifest.
   * @param {string[]} args - none expected.
   * @returns {Promise<string>} `STATUS=ok`.
   * @throws {Gaps} when any unit is uncovered.
   */
  async _check(manifest, args) {
    this._noArgs('check', args);

    const { recorded, units } = await this._context(manifest);
    const gaps = SpecCoverage.gaps(units, recorded.coverage);

    if (gaps.length > 0) {
      throw new Gaps(gaps);
    }

    return 'STATUS=ok\n';
  }

  /**
   * `table <parent_draft_file>`: writes or replaces the `## Coverage`
   * section of the parent draft.
   * @param {SplitManifest} manifest - the split manifest.
   * @param {string} issueId - the parent issue's numeric id.
   * @param {string[]} args - `[parent_draft_file]`.
   * @returns {Promise<string>} `STATUS=ok`.
   * @throws {Gaps} when any unit is uncovered.
   * @throws {Refused} for a path that is not the parent's draft.
   */
  async _table(manifest, issueId, args) {
    if (args.length !== 1) {
      throw new Refused(`table takes exactly one argument, the parent draft file\n${USAGE}`);
    }

    const { recorded, units } = await this._context(manifest);
    const gaps = SpecCoverage.gaps(units, recorded.coverage);

    if (gaps.length > 0) {
      throw new Gaps(gaps);
    }

    const file = this._parentDraftPath(issueId, args[0]);
    let body;

    try {
      body = await readFile(file, 'utf8');
    } catch {
      throw new Refused(`parent draft not found: ${path.relative(this._repoContext.repoPath, file)}`);
    }

    await writeFile(file, SpecCoverage.replaceSection(body, SpecCoverage.table(units, recorded.coverage)));

    return 'STATUS=ok\n';
  }

  /**
   * @param {string} issueId - the parent issue's numeric id.
   * @param {string} draftFile - a bare name, a `docs/agents/issues/...`
   *   path, or an absolute path.
   * @returns {string} the parent draft's absolute path.
   * @throws {Refused} when it escapes the folder or is not named `<id>-*.md`.
   */
  _parentDraftPath(issueId, draftFile) {
    const issuesDir = path.join(this._repoContext.repoPath, ISSUES_DIR);
    const resolved = path.isAbsolute(draftFile)
      ? path.normalize(draftFile)
      : path.resolve(draftFile.startsWith(`${ISSUES_DIR}/`) ? this._repoContext.repoPath : issuesDir, draftFile);
    const relative = path.relative(issuesDir, resolved);

    if (relative === '' || relative.startsWith('..') || path.isAbsolute(relative) || relative.includes(path.sep)) {
      throw new Refused(`'${draftFile}' is not directly inside ${ISSUES_DIR}/`);
    }

    if (!new RegExp(`^${issueId}-.+\\.md$`).test(relative)) {
      throw new Refused(`'${relative}' is not the parent draft of #${issueId} (${issueId}-*.md)`);
    }

    return resolved;
  }

  /**
   * `resolve <draft>:<id>...`: after the push, swaps each covered title
   * for `#<id>` in the live parent's `## Coverage` section. Best-effort:
   * a failure is reported on stdout and the exit code stays `0`.
   * @param {string} issueId - the parent issue's numeric id.
   * @param {string[]} pairs - the `<draft_file>:<new_issue_id>` arguments.
   * @returns {Promise<string>} `STATUS=ok`, or `STATUS=failed` and `ERROR=`.
   */
  async _resolve(issueId, pairs) {
    try {
      await this._swapTitles(issueId, pairs);

      return 'STATUS=ok\n';
    } catch (error) {
      return `STATUS=failed\nERROR=${SpecDialogueMenu.clean(error.message)}\n`;
    }
  }

  /**
   * @param {string} issueId - the parent issue's numeric id.
   * @param {string[]} pairs - the `<draft_file>:<new_issue_id>` arguments.
   * @returns {Promise<void>} resolves once the parent is updated, or when
   *   there was nothing to change.
   * @throws {Error} on any failure.
   */
  async _swapTitles(issueId, pairs) {
    const swaps = [];

    for (const pair of pairs) {
      swaps.push(await this._swap(pair));
    }

    const client = this._issueClientFactory.issueClient(this._repoContext.repoPath);
    const current = (await client.getIssue(issueId)).body;
    const body = typeof current === 'string' ? current : '';
    const next = SpecCoverage.resolveTitles(body, swaps);

    if (next === null) {
      throw new Error('no Coverage section');
    }

    if (next !== body) {
      await client.updateIssue(issueId, { body: SpecPushGuard.check(body, next).body });
    }
  }

  /**
   * @param {string} pair - `<draft_file>:<new_issue_id>`.
   * @returns {Promise<{title: string, id: string}>} the draft's title and the new id.
   * @throws {Error} for a malformed pair or an unreadable draft.
   */
  async _swap(pair) {
    const split = pair.lastIndexOf(':');
    const file = pair.slice(0, split);
    const id = pair.slice(split + 1);

    if (split < 1 || !ID_PATTERN.test(id) || path.basename(file) === '') {
      throw new Error(`invalid pair '${pair}'`);
    }

    const draft = path.join(this._repoContext.repoPath, ISSUES_DIR, path.basename(file));
    const title = DraftTitle.of(await readFile(draft, 'utf8'));

    if (title === '') {
      throw new Error(`draft ${path.basename(file)} has no title`);
    }

    return { title, id };
  }

  /**
   * @param {string} name - the subcommand.
   * @param {string[]} args - its arguments.
   * @returns {void}
   * @throws {Refused} when there are any.
   */
  _noArgs(name, args) {
    if (args.length !== 0) {
      throw new Refused(`${name} takes no arguments\n${USAGE}`);
    }
  }

  /**
   * Runs a manifest write, turning its errors into the command's own.
   * @param {() => Promise<void>} action - the write.
   * @returns {Promise<void>} resolves once written.
   * @throws {Refused} for `NO_FLOW` and `INVALID`.
   */
  async _mapManifestError(action) {
    try {
      await action();
    } catch (error) {
      if (error.code === MANIFEST_ERROR.NO_FLOW || error.code === MANIFEST_ERROR.INVALID) {
        throw new Refused(error.message);
      }

      throw error;
    }
  }
}

export default ArcanumSplitIssueSpecCoverage;
