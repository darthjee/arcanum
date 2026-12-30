import { readFile } from 'node:fs/promises';
import path from 'node:path';
import DispatchFailure from '../../utils/errors/DispatchFailure.js';
import SpecDialogueMenu from '../../utils/spec-hub/SpecDialogueMenu.js';
import SpecHubMetadata from '../../utils/spec-hub/SpecHubMetadata.js';
import SpecTypeLabelApplier from '../../utils/spec-hub/SpecTypeLabelApplier.js';
import SpecTypeLabels from '../../utils/spec-hub/SpecTypeLabels.js';
import SplitManifest, { blockedByEdges, isSpecDriven, isSpecFlow, specDrivenEdges } from './SplitManifest.js';
import IssueClientFactory from '../../utils/github/IssueClientFactory.js';

const USAGE = 'Usage: spec_flow_link.sh <repo_path> <id> <draft_file>:<new_issue_id>...';
const ID_PATTERN = /^[0-9]+$/;
const EXIT_FAILED = 1;
const FOLD_SPAN = /(<!-- fold-issue -->)[\s\S]*?(<!-- \/fold-issue -->)/;

/**
 * Native-only `arcanum-split-issue-spec-flow-link` entrypoint
 * (`arcanum-split-issue/scripts/spec_flow_link.sh`): after the sub-issues
 * are pushed, puts each one's spec type label on it and creates the
 * "blocked by" edges of the recorded flow
 * (`docs/agents/architecture/spec-pipeline.md#blocked-by-ordering`,
 * "Edges per flow"). With no manifest, or flow `none` (Flow C), it makes
 * no `gh` or REST call at all and only removes any manifest.
 *
 * In Flow A and Flow B it also stamps the fold issue's `#N` into the
 * generation issue's body, between the `<!-- fold-issue -->` and
 * `<!-- /fold-issue -->` markers (both kept). A body without the markers,
 * or already stamped, is not updated.
 *
 * Idempotent and resumable: an existing label or dependency counts as
 * success (the blockers of each blocked issue are read first, and only the
 * missing edges are written). A failure keeps the manifest, so a re-run
 * adds only what is still missing. `LABELED` counts the labels ensured,
 * `LINKED` the edges that exist after the run (created or already there).
 *
 * A spec-driven split (`mode: spec_driven`) differs in three ways
 * (`docs/agents/architecture/spec-pipeline.md#split-reentrancy`,
 * "Dependency links"): every sub-issue gets the
 * implementation label, the edges are the ones the user confirmed in the
 * dialogue plus one making each implementation issue a blocker of the fold
 * issue the hub names, and a failed edge is best-effort: it is reported
 * with the `gh api` command that creates it, and the run still succeeds.
 */
class ArcanumSplitIssueSpecFlowLink {
  /**
   * @param {import('../../context/RepoContext.js').default} repoContext -
   *   the target repo's context (provides `repoPath` and the origin).
   * @param {object} [deps] - injectable collaborators, for testing.
   * @param {IssueClientFactory} [deps.issueClientFactory] - the issue
   *   client provider.
   * @param {SpecTypeLabelApplier} [deps.labelApplier] - applies the type
   *   labels. One instance per run, so the repo's label list is fetched once.
   */
  constructor(repoContext, {
    issueClientFactory = new IssueClientFactory(),
    labelApplier = new SpecTypeLabelApplier()
  } = {}) {
    this._repoContext = repoContext;
    this._issueClientFactory = issueClientFactory;
    this._labelApplier = labelApplier;
  }

  /**
   * @param {string} issueId - the parent issue's numeric id.
   * @param {...string} pairs - one `<draft_file>:<new_issue_id>` per
   *   sub-issue created in this run.
   * @returns {Promise<string>} `FLOW=none` and `STATUS=skipped`, or
   *   `FLOW=<flow>`, `STATUS=ok`, `LABELED=<n>` and `LINKED=<n>` (exit `0`).
   *   A spec-driven split prints `FLOW=none`, `MODE=spec_driven`,
   *   `STATUS=ok`, `LABELED`, `LINKED`, `FOLD=<n>|none`, an optional
   *   `FOLD_PROBLEM=` and one `FAILED_LINK=` per edge it could not create.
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

    if (isSpecDriven(recorded)) {
      return this._linkSpecDriven(manifest, recorded, pairs);
    }

    if (!recorded || !isSpecFlow(recorded.flow)) {
      await manifest.delete();

      return 'FLOW=none\nSTATUS=skipped\n';
    }

    const typed = this._typedIssues(recorded, pairs);
    const { repoRef } = await this._repoContext.resolveWithRef();

    for (const { id, type } of typed) {
      await this._labelApplier.apply(id, type, repoRef);
    }

    const byType = this._idsByType(typed);
    const edges = blockedByEdges(recorded.flow, byType);

    await this._ensureEdges(edges);
    await this._stampFold(byType);
    await manifest.delete();

    return `FLOW=${recorded.flow}\nSTATUS=ok\nLABELED=${typed.length}\nLINKED=${edges.length}\n`;
  }

  /**
   * Writes the fold issue's `#N` into the generation issue's marked span.
   * Only the body is updated, and only when it changes.
   * @param {{[type: string]: string[]}} byType - the new issue ids per type.
   * @returns {Promise<void>} resolves once stamped or found nothing to do.
   * @throws {Error} when the issue cannot be read or updated.
   */
  async _stampFold({ generation: [generationId] = [], fold: [foldId] = [] }) {
    if (!generationId || !foldId) {
      return;
    }

    const client = this._issueClientFactory.issueClient(this._repoContext.repoPath);
    const { body } = await client.getIssue(generationId);

    if (typeof body !== 'string') {
      return;
    }

    const next = body.replace(FOLD_SPAN, `$1#${foldId}$2`);

    if (next !== body) {
      await client.updateIssue(generationId, { body: next });
    }
  }

  /**
   * The spec-driven branch: labels, confirmed edges, fold edges.
   * @param {SplitManifest} manifest - the split manifest.
   * @param {object} recorded - the spec-driven manifest.
   * @param {string[]} pairs - the `<draft_file>:<new_issue_id>` arguments.
   * @returns {Promise<string>} the stdout lines.
   * @throws {Error} when a label cannot be applied or the pairs do not
   *   match the typed drafts; the manifest is kept.
   */
  async _linkSpecDriven(manifest, recorded, pairs) {
    const typed = this._typedIssues(recorded, pairs);
    const other = typed.find(({ type }) => type !== 'implementation');

    if (other) {
      throw new Error(`draft ${other.draft} has type ${other.type}; a spec-driven split creates implementation issues only`);
    }

    const { repo, repoRef } = await this._repoContext.resolveWithRef();

    for (const { id, type } of typed) {
      await this._labelApplier.apply(id, type, repoRef);
    }

    const idByDraft = Object.fromEntries(typed.map(({ draft, id }) => [draft, id]));
    const fold = await this._resolveFold(recorded, repo);
    const edges = specDrivenEdges(recorded, idByDraft);

    if (fold.number) {
      typed.forEach(({ id }) => edges.push({ blocked: fold.number, blocker: id }));
    }

    const failed = await this._ensureEdges(edges, { collectFailures: true });
    const lines = [
      'FLOW=none', 'MODE=spec_driven', 'STATUS=ok', `LABELED=${typed.length}`, `LINKED=${edges.length - failed.length}`,
      `FOLD=${fold.number ?? 'none'}`
    ];

    if (!fold.number) {
      lines.push(`FOLD_PROBLEM=${SpecDialogueMenu.clean(fold.problem)}`);
    }

    lines.push(...await this._failedLinkLines(failed, repo));

    if (failed.length === 0) {
      await manifest.delete();
    }

    return `${lines.join('\n')}\n`;
  }

  /**
   * Finds the fold issue the hub names, checking it before it is used:
   * a bare `#N`, open, carrying the fold type label, in this repository.
   * @param {{hub: (string|null)}} recorded - the manifest.
   * @param {string} repo - the resolved `owner/repo`.
   * @returns {Promise<{number: (string|undefined), problem: (string|undefined)}>}
   *   the fold issue number, or why there is none. Never throws.
   */
  async _resolveFold({ hub }, repo) {
    try {
      const number = await this._foldNumber(hub);
      const issue = await this._issueClientFactory.issueClient(this._repoContext.repoPath).getIssue(number);
      const problem = this._foldProblem(issue, number, repo);

      return problem ? { problem } : { number };
    } catch (error) {
      return { problem: error.foldProblem ?? 'the fold issue could not be checked' };
    }
  }

  /**
   * @param {(string|null)} hub - the recorded hub path.
   * @returns {Promise<string>} the validated fold issue number.
   * @throws {Error} carrying a `foldProblem` when the hub names none.
   */
  async _foldNumber(hub) {
    const problem = (foldProblem) => Object.assign(new Error(foldProblem), { foldProblem });

    if (!hub) {
      throw problem('no spec hub is recorded for this split');
    }

    let text;

    try {
      text = await readFile(path.join(this._repoContext.repoPath, hub), 'utf8');
    } catch {
      throw problem(`the recorded hub ${hub} cannot be read`);
    }

    const { foldedBy } = SpecHubMetadata.parse(text);

    if (foldedBy === null) {
      throw problem('the hub has no Folded by line');
    }

    const number = SpecHubMetadata.foldIssueNumber(foldedBy);

    if (number === null) {
      throw problem('the hub\'s Folded by value is not a bare #N');
    }

    return number;
  }

  /**
   * @param {object} issue - the fold issue, as GitHub reports it.
   * @param {string} number - its number.
   * @param {string} repo - the resolved `owner/repo`.
   * @returns {(string|null)} why it cannot be the fold issue, or null.
   */
  _foldProblem(issue, number, repo) {
    const labels = (issue?.labels ?? []).map((label) => (typeof label === 'string' ? label : label?.name));
    const repository = String(issue?.repository_url ?? '').toLowerCase();

    if (issue?.state !== 'open') {
      return `#${number} is not open`;
    }

    if (!SpecTypeLabels.typesOf(labels).includes('fold')) {
      return `#${number} does not carry the ${SpecTypeLabels.labelFor('fold')} label`;
    }

    return repository.endsWith(`/repos/${repo.toLowerCase()}`) ? null : `#${number} is not in ${repo}`;
  }

  /**
   * @param {Array<{blocked: string, blocker: string}>} failed - the edges that could not be created.
   * @param {string} repo - the resolved `owner/repo`.
   * @returns {Promise<string[]>} one `FAILED_LINK=` line per edge, built from
   *   validated numbers and `repo` only.
   */
  async _failedLinkLines(failed, repo) {
    const client = this._issueClientFactory.issueClient(this._repoContext.repoPath);
    const lines = [];

    for (const { blocked, blocker } of failed) {
      let databaseId = `<blocker database id of #${blocker}>`;

      try {
        const { id } = await client.getIssue(blocker);

        databaseId = Number.isInteger(id) ? String(id) : databaseId;
      } catch {
        // best-effort: keep the placeholder.
      }

      lines.push(`FAILED_LINK=gh api -X POST repos/${repo}/issues/${blocked}/dependencies/blocked_by -F issue_id=${databaseId}`);
    }

    return lines;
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
   * @param {object} [options] - options.
   * @param {boolean} [options.collectFailures] - when set, a failing edge
   *   is collected instead of thrown (best-effort).
   * @returns {Promise<Array<{blocked: string, blocker: string}>>} resolves
   *   once every edge exists, with the edges that could not be created
   *   (always empty unless `collectFailures`).
   * @throws {Error} on the first failing edge, unless `collectFailures`.
   */
  async _ensureEdges(edges, { collectFailures = false } = {}) {
    const client = this._issueClientFactory.issueClient(this._repoContext.repoPath);
    const blockedIssues = [...new Set(edges.map(({ blocked }) => blocked))];
    const failed = [];

    for (const blocked of blockedIssues) {
      const present = await this._presentBlockers(client, blocked, collectFailures);

      for (const edge of edges.filter((candidate) => candidate.blocked === blocked)) {
        if (!present.has(String(edge.blocker))) {
          await this._addEdge(client, edge, collectFailures ? failed : null);
        }
      }
    }

    return failed;
  }

  /**
   * @param {import('../../utils/github/IssueClient.js').default} client - the issue client.
   * @param {string} id - the blocked issue's id.
   * @param {boolean} bestEffort - whether an unreadable list is tolerated.
   * @returns {Promise<Set<string>>} the blockers present; empty when
   *   unreadable and tolerated (each add is then attempted and is idempotent).
   */
  async _presentBlockers(client, id, bestEffort) {
    try {
      return await this._currentBlockers(client, id);
    } catch (error) {
      if (bestEffort) {
        return new Set();
      }

      throw error;
    }
  }

  /**
   * @param {import('../../utils/github/IssueClient.js').default} client - the issue client.
   * @param {{blocked: string, blocker: string}} edge - the edge to create.
   * @param {Array<object>|null} failed - where a failure is collected, or
   *   null to throw it.
   * @returns {Promise<void>} resolves once the edge exists or was collected.
   */
  async _addEdge(client, { blocked, blocker }, failed) {
    try {
      await client.addBlockedBy(blocked, blocker);
    } catch (error) {
      if (!failed) {
        throw error;
      }

      failed.push({ blocked, blocker });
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
