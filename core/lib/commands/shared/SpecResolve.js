import SpecResolver from '../../utils/spec-hub/SpecResolver.js';
import SpecVerdict from '../../utils/spec-hub/SpecVerdict.js';
import IssueClientFactory from '../../utils/github/IssueClientFactory.js';
import IssueText from '../../utils/issue/IssueText.js';

const USAGE = 'Usage: spec-resolve <repo_path> <issue_id> [--json]';

const ID_PATTERN = /^[0-9]+$/;

const JSON_FLAG = '--json';

/**
 * Native-only `spec-resolve` entrypoint: fetches an issue's live body from
 * GitHub (the pointer's authority) and prints how the spec it declares
 * resolves, as `KEY=value` lines or, with `--json`, as one JSON object.
 * Every resolved state, `not_ready` included, is data and exits 0.
 */
class SpecResolve {
  /**
   * @param {import('../../context/RepoContext.js').default} repoContext -
   *   the target repo's context (provides `repoPath`).
   * @param {object} [deps] - injectable collaborators, for testing.
   * @param {IssueClientFactory} [deps.issueClientFactory] - the issue
   *   client provider.
   * @param {SpecResolver} [deps.resolver] - the spec resolver.
   */
  constructor(repoContext, {
    issueClientFactory = new IssueClientFactory(),
    resolver = new SpecResolver({ repoPath: repoContext.repoPath })
  } = {}) {
    this._repoContext = repoContext;
    this._issueClientFactory = issueClientFactory;
    this._resolver = resolver;
  }

  /**
   * Resolve the spec declared by issue `issueId`.
   * @param {string} issueId - the numeric issue id.
   * @param {...string} flags - only `--json` is accepted.
   * @returns {Promise<string>} the command's stdout.
   * @throws {Error} on a usage error, a failed fetch, or a hub or part that
   *   cannot be read.
   */
  async run(issueId, ...flags) {
    if (!ID_PATTERN.test(issueId ?? '') || flags.some((flag) => flag !== JSON_FLAG)) {
      throw new Error(USAGE);
    }

    const client = this._issueClientFactory.issueClient(this._repoContext.repoPath);
    const issue = await client.getIssue(issueId);
    const { result, invalidDetail } = await this._resolver.explain(
      IssueText.rawString(issue.body)
    );

    if (flags.includes(JSON_FLAG)) {
      return `${JSON.stringify(result)}\n`;
    }

    return SpecResolve.#lines(result, invalidDetail)
      .map(([key, value]) => `${key}=${String(value).replace(/[\r\n]/g, ' ')}\n`)
      .join('');
  }

  /**
   * The `KEY=value` pairs of a result, in output order.
   * @param {object} result - the resolver's result.
   * @param {(string|null)} invalidDetail - what made the pointer invalid.
   * @returns {Array<[string, string]>} the pairs.
   */
  static #lines(result, invalidDetail) {
    const lines = [['STATE', result.state]];

    if (result.hub) {
      lines.push(['HUB', result.hub]);
    }

    lines.push(...result.parts.map((part) => ['PART', part]));

    if (result.state === 'not_ready') {
      lines.push(
        ['REASON', result.reason],
        ['SOURCE_LINE', result.source_line],
        ...result.missing_parts.map((path) => ['MISSING_PART', path]),
        ['MESSAGE', SpecVerdict.message(result, invalidDetail)]
      );
    }

    return lines.concat(result.warnings.map((warning) => ['WARNING', warning]));
  }
}

export default SpecResolve;
