import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import IssueClientFactory from '../utils/github/IssueClientFactory.js';
import Origin from '../utils/git/Origin.js';
import IssueText from '../utils/issue/IssueText.js';

const ISSUES_DIR = 'docs/agents/issues';

/**
 * Issue creation: `create` (the REST-call-plus-file-write logic behind
 * `commands/shared/GithubIssue.js#create` and `RepoContext#createIssue`)
 * and `createWithLabels`. It lives in `services/` so that
 * `context/RepoContext.js` can depend on it without reaching into
 * `commands/` — per `core/lib/`'s one-way `commands` →
 * `context`/`services` → `utils` layering, it may only depend on `utils/`.
 * It may optionally accept a caller-supplied, duck-typed `{ repoPath }`
 * context object (never a real `RepoContext`, and never `import`ed from
 * `context/`) so callers that already have one can stop threading
 * `repoPath` per call.
 */
class GithubIssueService {
  /**
   * @param {object} [deps] - injectable collaborators, for testing.
   * @param {Origin} [deps.origin] - git-origin resolver.
   * @param {GithubToken} [deps.githubToken] - GitHub token resolver,
   *   forwarded into the default `IssueClientFactory`.
   * @param {Function} [deps.fetchFn] - `fetch`-compatible implementation,
   *   forwarded into the default `IssueClientFactory`.
   * @param {number} [deps.timeoutMs] - the REST call's abort timeout,
   *   forwarded into the default `IssueClientFactory`.
   * @param {{repoPath: string}} [deps.repoContext] - a caller-supplied,
   *   duck-typed context object (not an actual `RepoContext`), supplying a
   *   `repoPath` fallback for `#create`/`#createWithLabels` when no
   *   explicit `repoPath` argument is passed.
   * @param {Function} [deps.execFileAsync] - promisified `execFile`,
   *   forwarded into the default `IssueClientFactory`.
   * @param {IssueClientFactory} [deps.issueClientFactory] - the issue
   *   client provider; built from the collaborators above by default.
   */
  constructor({
    origin = new Origin(),
    repoContext,
    execFileAsync,
    githubToken,
    fetchFn,
    timeoutMs,
    issueClientFactory = new IssueClientFactory({
      origin, repoContext, execFileAsync, githubToken, fetchFn, timeoutMs
    })
  } = {}) {
    this._origin = origin;
    this._repoContext = repoContext;
    this._issueClientFactory = issueClientFactory;
  }

  /**
   * Native implementation of the `github-issue-create` migrated
   * entrypoint's underlying logic — mirrors `github_issue.sh`'s
   * `cmd_create` exactly: reads `file`'s contents (trailing newlines
   * stripped, matching `$(cat "$file")`'s command-substitution
   * trimming), creates the issue over the GitHub REST API, writes the
   * same body to `docs/agents/issues/`, and returns the fields
   * `cmd_create`'s stdout needs. Does not persist any per-issue state
   * file, matching the shell.
   * @param {string} [repoPath] - the target repo's local checkout path;
   *   falls back to `this._repoContext.repoPath` when omitted. An
   *   explicitly passed `repoPath` wins over the constructor context.
   * @param {string} title - the new issue's title.
   * @param {string} file - the local file whose contents become the
   *   issue's body.
   * @returns {Promise<string>} the `ID=...\nTITLE=...\nFILE=...\nDOMAIN=...\nREPO=...\n` output.
   */
  async create(repoPath, title, file) {
    const targetPath = repoPath ?? this._repoContext?.repoPath;
    // The shell then re-adds exactly one trailing newline via
    // `printf '%s\n'` when writing the local file — see `IssueText.readBody`.
    const body = await IssueText.readBody(file);

    const { domain, repo } = await this._origin.resolve(targetPath);
    const issue = await this._issueClientFactory.issueClient(targetPath).createIssue(title, body);
    const id = IssueText.rawString(issue.number);
    const normalized = IssueText.normalizeTitle(title);
    const filePath = `${ISSUES_DIR}/${id}-${normalized}.md`;

    await mkdir(path.join(targetPath, ISSUES_DIR), { recursive: true });
    await writeFile(path.join(targetPath, filePath), `${body}\n`);

    return `ID=${id}\nTITLE=${title}\nFILE=${filePath}\nDOMAIN=${domain}\nREPO=${repo}\n`;
  }

  /**
   * Creates an issue with its labels in a single REST call and returns
   * it, without writing anything under `docs/agents/issues/` — used by
   * `arcanum-create-issue-publish`, whose flow never touches the local
   * checkout (the next skill fetches the issue from GitHub). No retry:
   * a failed request rejects once.
   * @param {string} [repoPath] - the target repo's local checkout path;
   *   falls back to `this._repoContext.repoPath` when omitted.
   * @param {object} issue - the issue to create.
   * @param {string} issue.title - the new issue's title.
   * @param {string} issue.body - the new issue's body, used verbatim.
   * @param {string[]} [issue.labels] - the label names to apply.
   * @returns {Promise<{number: number, html_url: string}>} the created
   *   issue's number and web URL.
   * @throws {Error} `Error: could not create issue on <repo>` on a
   *   failed request.
   */
  async createWithLabels(repoPath, { title, body, labels = [] }) {
    const issue = await this._issueClientFactory.issueClient(repoPath).createIssue(title, body, labels);

    return { number: issue.number, html_url: issue.html_url };
  }
}

export default GithubIssueService;
