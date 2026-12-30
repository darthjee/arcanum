import IssueClientFactory from '../../utils/github/IssueClientFactory.js';

const USAGE = 'Usage: trusted-comments <repo_path> <issue_id>';

const ID_PATTERN = /^[0-9]+$/;

/** `author_association` values whose comments may state requirements. */
const TRUSTED_ASSOCIATIONS = ['OWNER', 'COLLABORATOR'];

/**
 * Native-only, read-only `trusted-comments` entrypoint: prints the comments
 * of an issue written by the owner or a collaborator, one `COMMENT=<json>`
 * line each (oldest first), then `COMMENTS=<n>` and `IGNORED=<n>`. Every
 * other comment is only counted, so its body never reaches the output.
 * All pages are read before anything is printed: a failure leaves no
 * partial output.
 */
class TrustedComments {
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
   * @param {string} id - the numeric issue id.
   * @param {...string} rest - nothing; anything is a usage error.
   * @returns {Promise<string>} the `COMMENT=` lines, `COMMENTS=` and
   *   `IGNORED=`.
   * @throws {Error} on a usage error or a failed fetch.
   */
  async run(id, ...rest) {
    if (!ID_PATTERN.test(id ?? '') || rest.length > 0) {
      throw new Error(USAGE);
    }

    const client = this._issueClientFactory.issueClient(this._repoContext.repoPath);
    const comments = await client.listIssueComments(id);
    const trusted = comments.filter((comment) => TRUSTED_ASSOCIATIONS.includes(comment.author_association));

    return [
      ...trusted.map((comment) => `COMMENT=${JSON.stringify({
        author: comment.user?.login ?? '',
        association: comment.author_association,
        createdAt: comment.created_at,
        body: comment.body ?? ''
      })}`),
      `COMMENTS=${trusted.length}`,
      `IGNORED=${comments.length - trusted.length}`
    ].map((line) => `${line}\n`).join('');
  }
}

export default TrustedComments;
