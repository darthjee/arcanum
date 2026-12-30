import IssueClient from './IssueClient.js';
import GithubToken from './GithubToken.js';
import Origin from '../git/Origin.js';

const DEFAULT_TIMEOUT_MS = 30000;

/**
 * Builds per-repo `IssueClient` instances. It talks to `Origin`/
 * `GithubToken` directly and hands `IssueClient` a plain object satisfying
 * its `context` shape (`resolveWithRef`/`getToken`), so it never depends on
 * `context/RepoContext.js`, per `core/lib/`'s one-way layering.
 */
class IssueClientFactory {
  /**
   * @param {object} [deps] - injectable collaborators, for testing.
   * @param {Origin} [deps.origin] - git-origin resolver.
   * @param {GithubToken} [deps.githubToken] - GitHub token resolver;
   *   defaults to a `GithubToken` built with
   *   `{ repoContext, execFileAsync }` when omitted.
   * @param {Function} [deps.fetchFn] - `fetch`-compatible implementation
   *   (global `fetch` by default).
   * @param {number} [deps.timeoutMs] - the REST call's abort timeout,
   *   overridable for tests (defaults to the real 30s protocol value).
   * @param {{repoPath: string}} [deps.repoContext] - a caller-supplied,
   *   duck-typed context object (not an actual `RepoContext`), supplying a
   *   `repoPath` fallback for `#issueClient` when no explicit `repoPath`
   *   argument is passed.
   * @param {Function} [deps.execFileAsync] - promisified `execFile`,
   *   forwarded into the self-built default `GithubToken` when
   *   `githubToken` is omitted; ignored when `githubToken` is explicitly
   *   injected, since an injected collaborator must not be silently
   *   overridden.
   */
  constructor({
    origin = new Origin(),
    repoContext,
    execFileAsync,
    githubToken = new GithubToken({ repoContext, execFileAsync }),
    fetchFn = fetch,
    timeoutMs = DEFAULT_TIMEOUT_MS
  } = {}) {
    this._origin = origin;
    this._githubToken = githubToken;
    this._fetch = fetchFn;
    this._timeoutMs = timeoutMs;
    this._repoContext = repoContext;
  }

  /**
   * Build a per-call `IssueClient`, resolved against `repoPath`.
   * @param {string} [repoPath] - the target repo's local checkout path;
   *   falls back to `this._repoContext.repoPath` when omitted. An
   *   explicitly passed `repoPath` wins over the constructor context.
   * @returns {IssueClient} the per-call `IssueClient`.
   */
  issueClient(repoPath) {
    const targetPath = repoPath ?? this._repoContext?.repoPath;
    const context = {
      resolveWithRef: () => this._origin.resolveWithRef(targetPath),
      getToken: () => this._githubToken.get(targetPath)
    };

    return new IssueClient({ context, fetchFn: this._fetch, timeoutMs: this._timeoutMs });
  }
}

export default IssueClientFactory;
