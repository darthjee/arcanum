import GithubIssueService from '../../services/GithubIssueService.js';
import SpecHubPointer from '../../utils/spec-hub/SpecHubPointer.js';
import SpecResolver from '../../utils/spec-hub/SpecResolver.js';

const USAGE = 'Usage: spec-resolve <repo_path> <issue_id> [--json]';

const ID_PATTERN = /^[0-9]+$/;

const JSON_FLAG = '--json';

/** How many characters of a commit sha the verdict shows. */
const SHORT_SHA_LENGTH = 7;

/** Separates the verdicts of several missing parts on the one `MESSAGE=` line. */
const VERDICT_SEPARATOR = ' | ';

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
   * @param {GithubIssueService} [deps.githubIssueService] - the issue
   *   client provider.
   * @param {SpecResolver} [deps.resolver] - the spec resolver.
   */
  constructor(repoContext, {
    githubIssueService = new GithubIssueService(),
    resolver = new SpecResolver({ repoPath: repoContext.repoPath })
  } = {}) {
    this._repoContext = repoContext;
    this._githubIssueService = githubIssueService;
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

    const client = this._githubIssueService.issueClient(this._repoContext.repoPath);
    const issue = await client.getIssue(issueId);
    const { result, invalidDetail } = await this._resolver.explain(
      this._githubIssueService.rawString(issue.body)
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
        ['MESSAGE', SpecResolve.#message(result, invalidDetail)]
      );
    }

    return lines.concat(result.warnings.map((warning) => ['WARNING', warning]));
  }

  /**
   * The one-line verdict of a `not_ready` result.
   * @param {object} result - the resolver's result.
   * @param {(string|null)} invalidDetail - what made the pointer invalid.
   * @returns {string} the verdict.
   */
  static #message(result, invalidDetail) {
    if (result.reason === 'invalid') {
      const path = result.hub ?? SpecResolve.#declaredValue(result.source_line);

      return `${SpecResolve.#claim(path)} it is invalid: ${invalidDetail}`;
    }

    return result.missing_parts
      .map((path) => `${SpecResolve.#claim(path)} ${SpecResolve.#verdict(result.evidence[path])}`)
      .join(VERDICT_SEPARATOR);
  }

  /**
   * The contradiction every verdict opens with.
   * @param {string} path - the declared or missing path.
   * @returns {string} the opening.
   */
  static #claim(path) {
    return `the issue declares a spec at \`${path}\` and`;
  }

  /**
   * What an invalid pointer line declares: its link text when it has one,
   * otherwise the whole value.
   * @param {string} sourceLine - the raw pointer line.
   * @returns {string} the declared value.
   */
  static #declaredValue(sourceLine) {
    const { match } = SpecHubPointer.parse(sourceLine);

    return match.text ?? match.normalized.replace(/^\*\*Spec hub:\*\*\s*/, '');
  }

  /**
   * The evidence of one missing path, in words.
   * @param {{history: string, commit: (string|null), renamed_to: (string|null),
   *   folded_into: Array<{file: string}>}} evidence - the path's evidence.
   * @returns {string} the verdict.
   */
  static #verdict({ history, commit, renamed_to: renamedTo, folded_into: foldedInto }) {
    const verdicts = [SpecResolve.#historyVerdict(history, commit, renamedTo)];

    if (foldedInto.length > 0) {
      const files = [...new Set(foldedInto.map(({ file }) => `\`${file}\``))];

      verdicts.push(`content folded into ${files.join(', ')}`);
    }

    return verdicts.join('; ');
  }

  /**
   * The history of a missing path, in words.
   * @param {string} history - `none`, `deleted` or `unknown`.
   * @param {(string|null)} commit - the deleting commit.
   * @param {(string|null)} renamedTo - the new hub path.
   * @returns {string} the wording.
   */
  static #historyVerdict(history, commit, renamedTo) {
    if (renamedTo) {
      return `it was renamed to \`${renamedTo}\``;
    }

    if (history === 'deleted') {
      return `it was deleted in \`${commit.slice(0, SHORT_SHA_LENGTH)}\``;
    }

    if (history === 'none') {
      return 'it does not exist; spec generation has not run yet';
    }

    return 'it does not exist; its history is unavailable';
  }
}

export default SpecResolve;
