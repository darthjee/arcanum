import RepoConfig from '../../../../shared/lib/config/RepoConfig.js';
import DispatchFailure from '../../utils/errors/DispatchFailure.js';
import SpecFoldPreflight from '../../utils/spec-hub/SpecFoldPreflight.js';
import SpecFoldVerify from '../../utils/spec-hub/SpecFoldVerify.js';
import SpecHubPointer from '../../utils/spec-hub/SpecHubPointer.js';
import IssueClientFactory from '../../utils/github/IssueClientFactory.js';

const USAGE = 'Usage: spec_fold_check.sh <repo_path> [--verify] <hub path> <fold issue>';

const ISSUE_PATTERN = /^[0-9]+$/;

const VERIFY_FLAG = '--verify';

/**
 * Native-only `spec-fold-check` entrypoint, as
 * `docs/agents/architecture/spec-pipeline.md#fold` defines it. The
 * preflight checks the spec on the base ref before the fold edits
 * anything; `--verify` checks the fold PR's working tree afterwards. Both
 * are read-only. A pass prints `STATUS=pass`; a refusal prints
 * `STATUS=fail` and one `FAIL=<check>: <detail>` line per failure, and
 * exits 1.
 */
class SpecFoldCheck {
  /**
   * @param {import('../../context/RepoContext.js').default} repoContext -
   *   the target repo's context (provides `repoPath`).
   * @param {object} [deps] - injectable collaborators, for testing.
   * @param {IssueClientFactory} [deps.issueClientFactory] - the issue
   *   client provider, for the preflight's open-issue listing.
   * @param {{check: Function}} [deps.preflight] - the preflight checks.
   * @param {{check: Function}} [deps.verify] - the post-fold checks.
   */
  constructor(repoContext, { issueClientFactory = new IssueClientFactory(), preflight, verify } = {}) {
    this._repoContext = repoContext;
    this._issueClientFactory = issueClientFactory;
    this._preflight = preflight;
    this._verify = verify;
  }

  /**
   * Run the preflight, or the post-fold verification with `--verify`.
   * @param {...string} args - `[--verify] <hub path> <fold issue>`.
   * @returns {Promise<string>} `STATUS=pass\n`.
   * @throws {Error} on a usage error, a failed listing, or a hub or base
   *   ref that cannot be read.
   * @throws {DispatchFailure} `STATUS=fail` plus one `FAIL=` line per
   *   failure, exit 1, when a check refuses.
   */
  async run(...args) {
    const verifying = args[0] === VERIFY_FLAG;
    const [hubPath, foldIssue, ...extra] = verifying ? args.slice(1) : args;

    if (!SpecHubPointer.isHubPath(hubPath) || !ISSUE_PATTERN.test(foldIssue ?? '') || extra.length > 0) {
      throw new Error(USAGE);
    }

    const checker = verifying ? this.#verifier() : this.#preflight();
    const failures = await checker.check(hubPath, foldIssue);

    if (failures.length === 0) {
      return 'STATUS=pass\n';
    }

    throw new DispatchFailure(SpecFoldCheck.#stdout(failures), 1);
  }

  /**
   * @returns {{check: Function}} the injected or default preflight.
   */
  #preflight() {
    const { repoPath } = this._repoContext;

    return this._preflight ?? new SpecFoldPreflight({
      repoPath,
      repoConfig: new RepoConfig(this._repoContext),
      issueClient: this._issueClientFactory.issueClient(repoPath)
    });
  }

  /**
   * @returns {{check: Function}} the injected or default verification.
   */
  #verifier() {
    return this._verify ?? new SpecFoldVerify({ repoPath: this._repoContext.repoPath });
  }

  /**
   * @param {Array<{check: string, detail: string}>} failures - the failures.
   * @returns {string} the refusal's stdout.
   */
  static #stdout(failures) {
    return failures.reduce(
      (out, { check, detail }) => `${out}FAIL=${check}: ${String(detail).replace(/[\r\n]/g, ' ')}\n`,
      'STATUS=fail\n'
    );
  }
}

export default SpecFoldCheck;
