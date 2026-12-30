import BlockerReport from '../../utils/issue/BlockerReport.js';
import DispatchFailure from '../../utils/errors/DispatchFailure.js';
import IssueClientFactory from '../../utils/github/IssueClientFactory.js';

const USAGE = 'Usage: issue-blockers <repo_path> <issue_id>';

const ID_PATTERN = /^[0-9]+$/;

/**
 * Native-only, read-only `issue-blockers` entrypoint: lists an issue's
 * GitHub "blocked by" dependencies, one `BLOCKER=... SATISFIED=...` line
 * each, then `STATUS=ok`. Any fetch failure prints exactly
 * `STATUS=failed` on stdout, the reason on stderr, and exits 1 — "no
 * blockers" is never reported for an unknown state. Never creates a
 * dependency edge.
 */
class IssueBlockers {
  /**
   * @param {import('../../context/RepoContext.js').default} repoContext -
   *   the target repo's context (provides `repoPath`, the origin and the
   *   issue client provider).
   * @param {object} [deps] - injectable collaborators, for testing.
   * @param {IssueClientFactory} [deps.issueClientFactory] - the issue
   *   client provider.
   * @param {{write: Function}} [deps.stderr] - the stream the failure
   *   reason is written to.
   */
  constructor(repoContext, {
    issueClientFactory = new IssueClientFactory(),
    stderr = process.stderr
  } = {}) {
    this._repoContext = repoContext;
    this._issueClientFactory = issueClientFactory;
    this._stderr = stderr;
  }

  /**
   * @param {string} issueId - the numeric issue id.
   * @returns {Promise<string>} the blocker lines followed by `STATUS=ok`.
   * @throws {DispatchFailure} `STATUS=failed` (exit 1) on a usage error
   *   or any failed fetch.
   */
  async run(issueId) {
    try {
      if (!ID_PATTERN.test(issueId ?? '')) {
        throw new Error(USAGE);
      }

      const { repo } = await this._repoContext.resolveWithRef();
      const client = this._issueClientFactory.issueClient(this._repoContext.repoPath);
      const blockers = await client.getBlockedBy(issueId);

      if (!Array.isArray(blockers)) {
        throw new Error(`Error: could not fetch blockers of #${issueId} from ${repo}`);
      }

      const lines = BlockerReport.format(BlockerReport.fromApi(blockers, repo));

      return `${[...lines, 'STATUS=ok'].join('\n')}\n`;
    } catch (error) {
      this._stderr.write(`${error.message}\n`);
      throw new DispatchFailure('STATUS=failed\n', 1);
    }
  }
}

export default IssueBlockers;
