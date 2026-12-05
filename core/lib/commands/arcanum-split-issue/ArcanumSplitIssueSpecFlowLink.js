import path from 'node:path';
import GithubIssueService from '../../services/GithubIssueService.js';
import DispatchFailure from '../../utils/errors/DispatchFailure.js';
import SpecDialogueMenu from '../../utils/spec-hub/SpecDialogueMenu.js';
import SpecTypeLabelApplier from '../../utils/spec-hub/SpecTypeLabelApplier.js';
import SplitManifest, { blockedByEdges, isSpecFlow } from './SplitManifest.js';

const USAGE = 'Usage: spec_flow_link.sh <repo_path> <id> <draft_file>:<new_issue_id>...';
const ID_PATTERN = /^[0-9]+$/;
const EXIT_FAILED = 1;

/**
 * Native-only `arcanum-split-issue-spec-flow-link` entrypoint
 * (`arcanum-split-issue/scripts/spec_flow_link.sh`): after the sub-issues
 * are pushed, puts each one's spec type label on it and creates the
 * "blocked by" edges of the recorded flow (`ordering.md`, "Edges per
 * flow"). With no manifest, or flow `none` (Flow C), it makes no `gh` or
 * REST call at all and only removes any manifest.
 *
 * Idempotent and resumable: an existing label or dependency counts as
 * success (the blockers of each blocked issue are read first, and only the
 * missing edges are written). A failure keeps the manifest, so a re-run
 * adds only what is still missing. `LABELED` counts the labels ensured,
 * `LINKED` the edges that exist after the run (created or already there).
 */
class ArcanumSplitIssueSpecFlowLink {
  /**
   * @param {import('../../context/RepoContext.js').default} repoContext -
   *   the target repo's context (provides `repoPath` and the origin).
   * @param {object} [deps] - injectable collaborators, for testing.
   * @param {GithubIssueService} [deps.githubIssueService] - the issue
   *   client provider.
   * @param {SpecTypeLabelApplier} [deps.labelApplier] - applies the type
   *   labels. One instance per run, so the repo's label list is fetched once.
   */
  constructor(repoContext, {
    githubIssueService = new GithubIssueService(),
    labelApplier = new SpecTypeLabelApplier()
  } = {}) {
    this._repoContext = repoContext;
    this._githubIssueService = githubIssueService;
    this._labelApplier = labelApplier;
  }

  /**
   * @param {string} issueId - the parent issue's numeric id.
   * @param {...string} pairs - one `<draft_file>:<new_issue_id>` per
   *   sub-issue created in this run.
   * @returns {Promise<string>} `FLOW=none` and `STATUS=skipped`, or
   *   `FLOW=<flow>`, `STATUS=ok`, `LABELED=<n>` and `LINKED=<n>` (exit `0`).
   * @throws {DispatchFailure} `STATUS=failed` and `ERROR=<text>` (exit `1`)
   *   on any failure; the manifest is kept.
   */
  async run(issueId, ...pairs) {
    try {
      return await this._link(issueId, pairs);
    } catch (error) {
      if (error instanceof DispatchFailure) {
        throw error;
      }

      throw new DispatchFailure(`STATUS=failed\nERROR=${SpecDialogueMenu.clean(error.message)}\n`, EXIT_FAILED);
    }
  }

  /**
   * @param {string} issueId - the parent issue's numeric id.
   * @param {string[]} pairs - the `<draft_file>:<new_issue_id>` arguments.
   * @returns {Promise<string>} the stdout lines.
   */
  async _link(issueId, pairs) {
    if (!this._repoContext.repoPath || !ID_PATTERN.test(issueId ?? '')) {
      throw new Error(USAGE);
    }

    const manifest = new SplitManifest(this._repoContext.repoPath, issueId);
    const recorded = await manifest.read();

    if (!recorded || !isSpecFlow(recorded.flow)) {
      await manifest.delete();

      return 'FLOW=none\nSTATUS=skipped\n';
    }

    const typed = this._typedIssues(recorded, pairs);
    const { repoRef } = await this._repoContext.resolveWithRef();

    for (const { id, type } of typed) {
      await this._labelApplier.apply(id, type, repoRef);
    }

    const edges = blockedByEdges(recorded.flow, this._idsByType(typed));

    await this._ensureEdges(edges);
    await manifest.delete();

    return `FLOW=${recorded.flow}\nSTATUS=ok\nLABELED=${typed.length}\nLINKED=${edges.length}\n`;
  }

  /**
   * Maps each pair's draft to its recorded type, in count order, and checks
   * the pairs cover exactly the typed drafts.
   * @param {{types: {[key: string]: string}}} recorded - the manifest.
   * @param {string[]} pairs - the `<draft_file>:<new_issue_id>` arguments.
   * @returns {Array<{draft: string, id: string, type: string}>} the
   *   sub-issues, sorted by draft name.
   * @throws {Error} on a malformed pair, a draft with no recorded type, or
   *   a typed draft with no created issue.
   */
  _typedIssues({ types }, pairs) {
    const issues = pairs.map((pair) => this._parsePair(pair));
    const seen = new Set();

    for (const { draft } of issues) {
      if (seen.has(draft)) {
        throw new Error(`draft ${draft} appears more than once`);
      }

      seen.add(draft);

      if (types[draft] === undefined) {
        throw new Error(`draft ${draft} has no type recorded`);
      }
    }

    const uncreated = Object.keys(types).find((draft) => !seen.has(draft));

    if (uncreated) {
      throw new Error(`typed draft ${uncreated} has no created issue id`);
    }

    return issues
      .map((issue) => ({ ...issue, type: types[issue.draft] }))
      .sort((a, b) => (a.draft < b.draft ? -1 : 1));
  }

  /**
   * @param {string} pair - `<draft_file>:<new_issue_id>`.
   * @returns {{draft: string, id: string}} the draft's basename and the new id.
   * @throws {Error} when the pair is not of that shape.
   */
  _parsePair(pair) {
    const split = pair.lastIndexOf(':');
    const file = pair.slice(0, split);
    const id = pair.slice(split + 1);

    if (split < 1 || !ID_PATTERN.test(id) || path.basename(file) === '') {
      throw new Error(`invalid pair '${pair}'\n${USAGE}`);
    }

    return { draft: path.basename(file), id };
  }

  /**
   * @param {Array<{id: string, type: string}>} typed - the sub-issues, in count order.
   * @returns {{[type: string]: string[]}} the new issue ids per type, in count order.
   */
  _idsByType(typed) {
    const byType = {};

    typed.forEach(({ id, type }) => {
      byType[type] = [...(byType[type] ?? []), id];
    });

    return byType;
  }

  /**
   * Creates the missing edges. Each blocked issue's current blockers are
   * read once, and only the blockers it lacks are written.
   * @param {Array<{blocked: string, blocker: string}>} edges - every edge the flow needs.
   * @returns {Promise<void>} resolves once every edge exists.
   */
  async _ensureEdges(edges) {
    const client = this._githubIssueService.issueClient(this._repoContext.repoPath);
    const blockedIssues = [...new Set(edges.map(({ blocked }) => blocked))];

    for (const blocked of blockedIssues) {
      const present = await this._currentBlockers(client, blocked);

      for (const { blocker } of edges.filter((edge) => edge.blocked === blocked)) {
        if (!present.has(String(blocker))) {
          await client.addBlockedBy(blocked, blocker);
        }
      }
    }
  }

  /**
   * @param {import('../../utils/github/IssueClient.js').default} client - the issue client.
   * @param {string} id - the blocked issue's id.
   * @returns {Promise<Set<string>>} the numbers of the issues already blocking `id`.
   * @throws {Error} when the blockers cannot be read.
   */
  async _currentBlockers(client, id) {
    const blockers = await client.getBlockedBy(id);

    if (!Array.isArray(blockers)) {
      throw new Error(`could not read the blockers of issue #${id}`);
    }

    return new Set(blockers.map(({ number }) => String(number)));
  }
}

export default ArcanumSplitIssueSpecFlowLink;
