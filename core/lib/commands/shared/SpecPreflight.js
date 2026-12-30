import SpecHubPointer from '../../utils/spec-hub/SpecHubPointer.js';
import SpecResolver from '../../utils/spec-hub/SpecResolver.js';
import SpecVerdict from '../../utils/spec-hub/SpecVerdict.js';
import SpecDrift from './SpecDrift.js';
import IssueClientFactory from '../../utils/github/IssueClientFactory.js';
import IssueText from '../../utils/issue/IssueText.js';

const USAGE = 'Usage: spec-preflight <repo_path> <issue_id> <plan_dir>';

const ID_PATTERN = /^[0-9]+$/;

const KEY_PREFIX = /^\*\*Spec hub:\*\*\s*/;

const GENERATION_LABEL = 'Spec Generation';

/**
 * Native-only `spec-preflight` entrypoint: the check `auto-fix-issue` runs
 * before changing code. It compares the spec the issue declares now with the
 * one the plan was written against, and prints a single verdict, so the fix
 * step never decides on its own whether to proceed.
 *
 * Output (exit 0 for every verdict): `PREFLIGHT=ok|fail` and
 * `SUMMARY=<summary, empty when ok>`. The summaries start with the prefixes
 * the orchestrators match on (`spec not ready:`, `spec changed since
 * planning:`); only the prefix is a contract. When the verdict is ok, a
 * `HUB=` line follows: empty when the issue declares no spec, otherwise the
 * repo-relative hub path, then one `PART=<repo-relative part path>` line per
 * part the resolver returned, in order (none for a single-file hub). A `fail`
 * verdict prints only the first two lines.
 */
class SpecPreflight {
  /**
   * @param {import('../../context/RepoContext.js').default} repoContext -
   *   the target repo's context (provides `repoPath`).
   * @param {object} [deps] - injectable collaborators, for testing.
   * @param {IssueClientFactory} [deps.issueClientFactory] - the issue
   *   client provider.
   * @param {SpecResolver} [deps.resolver] - the spec resolver.
   * @param {SpecDrift} [deps.drift] - the plan drift checker.
   */
  constructor(repoContext, {
    issueClientFactory = new IssueClientFactory(),
    resolver = new SpecResolver({ repoPath: repoContext.repoPath }),
    drift = new SpecDrift(repoContext)
  } = {}) {
    this._repoContext = repoContext;
    this._issueClientFactory = issueClientFactory;
    this._resolver = resolver;
    this._drift = drift;
  }

  /**
   * Decide whether the fix step may proceed.
   * @param {string} issueId - the numeric issue id.
   * @param {string} planDir - the repo-relative plan directory.
   * @returns {Promise<string>} the command's stdout.
   * @throws {Error} on a usage error, a failed fetch, a plan without
   *   `plan.md`, or a hub path in the plan that is not allowed.
   */
  async run(issueId, planDir) {
    if (!ID_PATTERN.test(issueId ?? '') || !planDir || planDir.startsWith('-')) {
      throw new Error(USAGE);
    }

    const { summary, result } = await this.inspect(issueId, planDir);

    return SpecPreflight.#format(summary, result);
  }

  /**
   * Work out the verdict and return it with the inputs it was decided on,
   * so other commands (`plan-recovery`) reuse the same decision instead of
   * re-deriving it or parsing the summary. Does not validate its arguments.
   * @param {string} issueId - the numeric issue id.
   * @param {string} planDir - the repo-relative plan directory.
   * @returns {Promise<{verdict: ('ok'|'not_ready'|'changed'), summary: string,
   *   result: object, plan: (object|null)}>} the verdict (`ok`, `not_ready`
   *   for a `spec not ready:` summary, `changed` for a `spec changed since
   *   planning:` one), the summary (empty when ok), the resolver's result
   *   for the issue's live body, and `SpecDrift#check`'s result for the plan
   *   (`null` when the spec is not ready, since the plan is not read).
   * @throws {Error} on a failed fetch, a plan without `plan.md`, or a hub
   *   path in the plan that is not allowed.
   */
  async inspect(issueId, planDir) {
    const client = this._issueClientFactory.issueClient(this._repoContext.repoPath);
    const issue = await client.getIssue(issueId);
    const { result, invalidDetail } = await this._resolver.explain(
      IssueText.rawString(issue.body)
    );

    if (result.state === 'not_ready') {
      if (SpecPreflight.#isExemptGeneration(result, issue)) {
        return { verdict: 'ok', summary: '', result, plan: null };
      }

      return { verdict: 'not_ready', summary: SpecPreflight.#notReady(result, invalidDetail), result, plan: null };
    }

    const plan = await this._drift.check(planDir);
    const summary = SpecPreflight.#verdict(result, plan, issueId);

    return { verdict: summary === '' ? 'ok' : 'changed', summary, result, plan };
  }

  /**
   * Apply rules 2 to 6 of the verdict table.
   * @param {object} result - the resolver's `none` or `ready` result.
   * @param {{hub: (string|undefined), drift: string}} plan - the plan's check.
   * @param {string} issueId - the numeric issue id.
   * @returns {string} the summary, empty when the verdict is ok.
   */
  static #verdict(result, plan, issueId) {
    if (result.state === 'none') {
      return plan.hub ? SpecPreflight.#changed(plan.hub, issueId) : '';
    }

    if (plan.hub !== result.hub || ['changed', 'missing'].includes(plan.drift)) {
      return SpecPreflight.#changed(result.hub, issueId);
    }

    return '';
  }

  /**
   * Whether a `not_ready`, hub-missing result is exempt because the issue is
   * itself the request to generate that spec: the hub has no history yet,
   * and the issue carries the `Spec Generation` label.
   * @param {object} result - the resolver's `not_ready` result.
   * @param {object} issue - the raw GitHub issue, as `getIssue` returns it.
   * @returns {boolean} whether the `not_ready` verdict is exempt.
   */
  static #isExemptGeneration(result, issue) {
    return result.reason === 'missing'
      && result.evidence[result.hub]?.history === 'none'
      && (issue.labels ?? []).some((label) => label.name === GENERATION_LABEL);
  }

  /**
   * The `spec not ready:` summary, as `auto-plan-issue` builds it.
   * @param {object} result - the resolver's `not_ready` result.
   * @param {(string|null)} invalidDetail - what made the pointer invalid.
   * @returns {string} the summary.
   */
  static #notReady(result, invalidDetail) {
    const path = result.hub ?? SpecPreflight.#declaredPath(result.source_line);

    return `spec not ready: ${result.reason} at ${path}; ${SpecVerdict.message(result, invalidDetail)}`;
  }

  /**
   * The path a pointer line declares when no hub resolved: its link target,
   * otherwise its link text, otherwise the whole value.
   * @param {string} sourceLine - the raw pointer line.
   * @returns {string} the declared path.
   */
  static #declaredPath(sourceLine) {
    const { match } = SpecHubPointer.parse(sourceLine);

    return match.target ?? match.text ?? match.normalized.replace(KEY_PREFIX, '');
  }

  /**
   * The `spec changed since planning:` summary, with the recovery hint.
   * @param {string} hub - the hub the summary names.
   * @param {string} issueId - the numeric issue id.
   * @returns {string} the summary.
   */
  static #changed(hub, issueId) {
    return `spec changed since planning: ${hub}; run /plan-issue ${issueId} to re-plan or re-stamp`;
  }

  /**
   * Format the output: the verdict and summary lines, plus the `HUB=` and
   * `PART=` lines when the verdict is ok.
   * @param {string} summary - the summary, empty when the verdict is ok.
   * @param {object} result - the resolver's result for the issue's body.
   * @returns {string} the output.
   */
  static #format(summary, result) {
    if (summary !== '') {
      return `PREFLIGHT=fail\nSUMMARY=${SpecPreflight.#oneLine(summary)}\n`;
    }

    const hub = result.state === 'ready' ? result.hub : '';
    const parts = result.state === 'ready' ? result.parts : [];
    const lines = ['PREFLIGHT=ok', 'SUMMARY=', `HUB=${SpecPreflight.#oneLine(hub)}`,
      ...parts.map((part) => `PART=${SpecPreflight.#oneLine(part)}`)];

    return `${lines.join('\n')}\n`;
  }

  /**
   * Replace any carriage return or newline with a space.
   * @param {string} value - the text to flatten.
   * @returns {string} the single-line text.
   */
  static #oneLine(value) {
    return value.replace(/[\r\n]/g, ' ');
  }
}

export default SpecPreflight;
