import GitHubClient from '../utils/github/GitHubClient.js';
import IssueClient from '../utils/github/IssueClient.js';
import { TAG_TO_LABEL } from '../utils/issue/Tags.js';

/** A valid issue id: a positive integer with no leading zero. */
const ID_PATTERN = /^[1-9]\d*$/;

/** Stage labels, furthest first, each with the phase it starts at. */
const STAGE_PHASES = [
  [TAG_TO_LABEL.ready, 'implement'],
  [TAG_TO_LABEL.refined, 'plan'],
  [TAG_TO_LABEL.created, 'discuss']
];

/**
 * A GitHub issue of a single repo, seen through its labels and open pull
 * request.
 *
 * It is unrelated to `IssueStateService` and
 * `commands/shared/IssueState.js`, which read and write the local
 * `.claude/state/issue-<id>.json` cache: this entity never touches
 * `.claude/state`. Labels and pull requests are the source of truth, so
 * nothing is stored or cached.
 */
class Issue {
  /**
   * @param {object} deps - the issue's id and collaborators.
   * @param {number|string} deps.id - the issue id, validated by `phase()`
   *   (the constructor never throws).
   * @param {import('../context/RepoContext.js').default} deps.context -
   *   the target repo's context.
   * @param {GitHubClient} [deps.githubClient] - looks up the open pull
   *   request.
   * @param {IssueClient} [deps.issueClient] - fetches the issue.
   */
  constructor({
    id,
    context,
    githubClient = new GitHubClient({ context }),
    issueClient = new IssueClient({ context })
  } = {}) {
    this._id = id;
    this._context = context;
    this._githubClient = githubClient;
    this._issueClient = issueClient;
  }

  /**
   * Tell which step the issue should be continued from. An open pull
   * request on `issue-<id>` wins over every label and is answered without
   * fetching the issue; otherwise the furthest stage label wins. The
   * phase is never guessed, and there are no retries.
   * @returns {Promise<'enhance'|'discuss'|'plan'|'implement'|'monitor'>}
   *   the issue's phase.
   * @throws {Error} `Error: invalid issue id '<id>'`, before any request.
   * @throws {Error} the context's own error when the repo or token cannot
   *   be resolved.
   * @throws {Error} `Error: could not look up the open pull request for
   *   #<id> on <repo>` when the lookup fails.
   * @throws {Error} `Error: could not fetch issue #<id> from <repo>` when
   *   the issue cannot be fetched or has no `labels` array.
   * @throws {Error} `Error: issue #<id> is not in <repo>` when the issue
   *   was transferred.
   * @throws {Error} `Error: #<id> is a pull request, not an issue`.
   */
  async phase() {
    this._validateId();

    const { repo } = await this._context.resolveWithRef();

    await this._context.getToken();

    if (await this._findOpenPr(repo)) {
      return 'monitor';
    }

    return this._phaseFromLabels(await this._fetchIssue(repo));
  }

  /**
   * @returns {void}
   * @throws {Error} when the id is not a positive integer, given as a
   *   number or a digit string.
   */
  _validateId() {
    const isScalar = typeof this._id === 'number' || typeof this._id === 'string';

    if (!isScalar || !ID_PATTERN.test(String(this._id))) {
      throw new Error(`Error: invalid issue id '${String(this._id)}'`);
    }
  }

  /**
   * @param {string} repo - the `<owner>/<name>` repo slug.
   * @returns {Promise<object|null>} the issue's open pull request, or
   *   `null`.
   * @throws {Error} when the lookup fails.
   */
  async _findOpenPr(repo) {
    try {
      return await this._githubClient.findOpenPr(`issue-${this._id}`);
    } catch {
      throw new Error(`Error: could not look up the open pull request for #${this._id} on ${repo}`);
    }
  }

  /**
   * Fetch the issue and check that it is the one asked for.
   * @param {string} repo - the `<owner>/<name>` repo slug.
   * @returns {Promise<{labels: Array}>} the raw issue object.
   * @throws {Error} on a failed fetch, a response with no `labels` array,
   *   a transferred issue or a pull request.
   */
  async _fetchIssue(repo) {
    const issue = await this._issueClient.getIssue(this._id);

    if (!Array.isArray(issue?.labels)) {
      throw new Error(`Error: could not fetch issue #${this._id} from ${repo}`);
    }

    if (issue.number !== Number(this._id) || !this._isInRepo(issue.repository_url, repo)) {
      throw new Error(`Error: issue #${this._id} is not in ${repo}`);
    }

    if (Object.hasOwn(issue, 'pull_request')) {
      throw new Error(`Error: #${this._id} is a pull request, not an issue`);
    }

    return issue;
  }

  /**
   * @param {string|undefined} repositoryUrl - the issue's
   *   `repository_url`.
   * @param {string} repo - the `<owner>/<name>` repo slug.
   * @returns {boolean} whether the URL ends in the repo, ignoring case.
   */
  _isInRepo(repositoryUrl, repo) {
    return typeof repositoryUrl === 'string' &&
      repositoryUrl.toLowerCase().endsWith(`/repos/${repo}`.toLowerCase());
  }

  /**
   * @param {{labels: Array}} issue - the raw issue object.
   * @returns {'enhance'|'discuss'|'plan'|'implement'} the phase of the
   *   furthest stage label, matching whole names ignoring case.
   */
  _phaseFromLabels({ labels }) {
    const names = new Set(labels
      .filter((label) => typeof label?.name === 'string')
      .map((label) => label.name.toLowerCase()));
    const stage = STAGE_PHASES.find(([label]) => names.has(label.toLowerCase()));

    return stage ? stage[1] : 'enhance';
  }
}

export default Issue;
