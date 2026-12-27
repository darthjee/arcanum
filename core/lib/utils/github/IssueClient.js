import GitHubTransport from './GitHubTransport.js';

/** Entries per page when listing issues or comments; a shorter page is the last one. */
const PAGE_SIZE = 100;

/**
 * All GitHub REST API communication for issue-domain (not PR-domain)
 * calls shared by `IssueTagger`/`GithubIssue`/`AutoFixAllReplyComment` —
 * extracted from those three classes' own duplicated raw-`fetch`
 * patterns. Bound to a single `RepoContext` at construction — `repo`/
 * `token` are resolved internally via `GitHubTransport` rather than
 * taken as method parameters, mirroring `GitHubClient`. A "failed
 * request" below means a rejected fetch (network error, timeout), a
 * non-ok response, or unparseable JSON — all mapped to the method's own
 * domain error.
 */
class IssueClient {
  /**
   * @param {object} deps - the client's collaborators.
   * @param {import('../../context/RepoContext.js').default} deps.context -
   *   the target repo's context, for `repo`/`token` resolution.
   * @param {typeof fetch} [deps.fetchFn] - `fetch`-compatible
   *   implementation (global `fetch` by default).
   * @param {number} [deps.timeoutMs] - each request's abort timeout,
   *   overridable for tests (defaults to the transport's real 30s
   *   protocol value).
   */
  constructor({ context, fetchFn, timeoutMs } = {}) {
    this._transport = new GitHubTransport({ context, fetchFn, timeoutMs });
  }

  /**
   * @param {string} id - the issue id.
   * @returns {Promise<object>} the parsed issue body (used for its
   *   `labels` array by `IssueTagger`, or its `title`/`body`/`state`/
   *   `updated_at`/`labels` fields by `GithubIssue#fetch`).
   * @throws {Error} `Error: could not fetch issue #<id> from <repo>` on
   *   a failed request.
   */
  async getIssue(id) {
    return this._transport.repoRequestJson(
      ({ repo }) => `/repos/${repo}/issues/${id}`,
      { message: ({ repo }) => `Error: could not fetch issue #${id} from ${repo}` }
    );
  }

  /**
   * Read-only: the parent of issue `id` (GitHub sub-issues).
   * @param {string} id - the issue id.
   * @returns {Promise<object|null>} the parent issue object, or `null`
   *   when the issue has no parent (a 404).
   * @throws {Error} `Error: could not fetch parent of #<id> from <repo>`
   *   on any other failed request.
   */
  async getParent(id) {
    const { repo } = await this._transport.repo();
    const failure = (response) => {
      const error = new Error(`Error: could not fetch parent of #${id} from ${repo}`);

      error.notFound = response?.status === 404;

      return error;
    };

    try {
      return await this._transport.requestJson(`/repos/${repo}/issues/${id}/parent`, { failure });
    } catch (error) {
      if (error.notFound) {
        return null;
      }
      throw error;
    }
  }

  /**
   * Read-only: the issues that block issue `id` (GitHub "blocked by"
   * dependencies). Fetches a single page of up to 100 blockers
   * (`per_page=100`); further pages are not followed.
   * @param {string} id - the issue id.
   * @returns {Promise<object[]>} the parsed blockers array, in GitHub's
   *   order (each with `number`, `state`, `state_reason` and
   *   `repository.full_name`).
   * @throws {Error} `Error: could not fetch blockers of #<id> from
   *   <repo>` on a failed request.
   */
  async getBlockedBy(id) {
    return this._transport.repoRequestJson(
      ({ repo }) => `/repos/${repo}/issues/${id}/dependencies/blocked_by?per_page=100`,
      { message: ({ repo }) => `Error: could not fetch blockers of #${id} from ${repo}` }
    );
  }

  /**
   * Makes issue `id` blocked by issue `blockerNumber` (a GitHub "blocked
   * by" dependency). The REST API takes the blocker's numeric database
   * id rather than its issue number, so this first reads the blocker
   * (`GET .../issues/<blockerNumber>`), then
   * `POST .../issues/<id>/dependencies/blocked_by` with `{ issue_id }`.
   * Idempotent: when the POST is refused (GitHub answers `422` for a
   * dependency that already exists) but a re-read of `id`'s blockers
   * lists `blockerNumber`, the edge is there and the call succeeds.
   * @param {string} id - the blocked issue's id.
   * @param {string} blockerNumber - the blocking issue's number.
   * @returns {Promise<void>} resolves once the dependency exists.
   * @throws {Error} `could not add blocker #<blockerNumber> to issue
   *   #<id> on <repo>` on any other failure.
   */
  async addBlockedBy(id, blockerNumber) {
    const { repo } = await this._transport.repo();
    const failure = () => new Error(`could not add blocker #${blockerNumber} to issue #${id} on ${repo}`);
    const blocker = await this._transport.requestJson(`/repos/${repo}/issues/${blockerNumber}`, { failure });

    if (!Number.isInteger(blocker?.id)) {
      throw failure();
    }

    try {
      await this._transport.request(`/repos/${repo}/issues/${id}/dependencies/blocked_by`, {
        method: 'POST',
        body: { issue_id: blocker.id },
        failure
      });
    } catch (error) {
      if (!(await this._isBlockedBy(id, blockerNumber))) {
        throw error;
      }
    }
  }

  /**
   * @param {string} id - the blocked issue's id.
   * @param {string} blockerNumber - the blocking issue's number.
   * @returns {Promise<boolean>} whether `id`'s blockers list
   *   `blockerNumber`; `false` when they cannot be read.
   */
  async _isBlockedBy(id, blockerNumber) {
    try {
      const blockers = await this.getBlockedBy(id);

      return Array.isArray(blockers) && blockers.some((blocker) => String(blocker?.number) === String(blockerNumber));
    } catch {
      return false;
    }
  }

  /**
   * Open issues (never pull requests) of the bound repo updated after
   * `since`, optionally restricted to `author` — the native equivalent
   * of `gh issue list -R <repo> [--author <user>] --state open --json
   * number,title,updatedAt,labels --search "updated:>SINCE" --limit
   * 100`, which itself goes through the search API.
   * @param {string} since - the ISO timestamp (`updated:>SINCE`).
   * @param {object} [opts] - options.
   * @param {string} [opts.author] - restricts to this author's issues
   *   when non-empty.
   * @returns {Promise<Array<{number: number, title: string, updatedAt: string, labels: Array<{name: string}>}>>}
   *   up to 100 matching issues, in `gh issue list --json`'s shape.
   * @throws {Error} `Error: could not search issues in <repo>` on a
   *   failed request.
   */
  async searchOpenIssuesUpdatedSince(since, { author } = {}) {
    const body = await this._transport.repoRequestJson(
      ({ repo }) => {
        const terms = [`repo:${repo}`, 'is:issue', 'is:open'];

        if (author) {
          terms.push(`author:${author}`);
        }

        terms.push(`updated:>${since}`);

        return `/search/issues?q=${encodeURIComponent(terms.join(' '))}&per_page=100`;
      },
      { message: ({ repo }) => `Error: could not search issues in ${repo}` }
    );
    const items = body && Array.isArray(body.items) ? body.items : [];

    return items.map((item) => ({
      number: item.number,
      title: item.title,
      updatedAt: item.updated_at,
      labels: (item.labels || []).map((label) => ({ name: label.name }))
    }));
  }

  /**
   * Read-only: every open issue of the bound repo (never a pull request),
   * read page by page through `GET /repos/{repo}/issues?state=open` until
   * a page holds fewer than 100 entries. Unlike the search API, it never
   * stops at a result cap.
   * @returns {Promise<Array<{number: number, title: string, body: string,
   *   labels: Array<{name: string}>}>>} the open issues.
   * @throws {Error} `Error: could not list open issues in <repo>` on a
   *   failed request.
   */
  async listOpenIssues() {
    const issues = [];

    for (let page = 1; ; page += 1) {
      const entries = await this._transport.repoRequestArray(
        ({ repo }) => `/repos/${repo}/issues?state=open&per_page=100&page=${page}`,
        { message: ({ repo }) => `Error: could not list open issues in ${repo}` }
      );

      issues.push(...entries.filter((entry) => !entry.pull_request).map((entry) => ({
        number: entry.number,
        title: entry.title,
        body: entry.body ?? '',
        labels: (entry.labels || []).map((label) => ({ name: label.name }))
      })));

      if (entries.length < PAGE_SIZE) {
        return issues;
      }
    }
  }

  /**
   * Read-only: every comment of issue `id`, oldest first, read page by
   * page until a page holds fewer than 100 entries. A response that is
   * not a list is a failure, never "no comments".
   * @param {string} id - the issue id.
   * @returns {Promise<object[]>} the parsed comments, in GitHub's order
   *   (each with `user.login`, `author_association`, `created_at` and
   *   `body`).
   * @throws {Error} `Error: could not list comments of #<id> in <repo>`
   *   when any page fails.
   */
  async listIssueComments(id) {
    const { repo } = await this._transport.repo();
    const failure = () => new Error(`Error: could not list comments of #${id} in ${repo}`);
    const comments = [];

    for (let page = 1; ; page += 1) {
      const entries = await this._transport.requestJson(
        `/repos/${repo}/issues/${id}/comments?per_page=${PAGE_SIZE}&page=${page}`,
        { failure }
      );

      if (!Array.isArray(entries)) {
        throw failure();
      }

      comments.push(...entries);

      if (entries.length < PAGE_SIZE) {
        return comments;
      }
    }
  }

  /**
   * @param {string} id - the issue id.
   * @param {string} label - the GitHub label name to add.
   * @returns {Promise<void>} resolves once added.
   * @throws {Error} `could not add label '<label>' to issue #<id> on
   *   <repo>` on a rejected fetch or non-ok response.
   */
  async addLabel(id, label) {
    await this._transport.repoRequest(({ repo }) => `/repos/${repo}/issues/${id}/labels`, {
      method: 'POST',
      body: { labels: [label] },
      message: ({ repo }) => `could not add label '${label}' to issue #${id} on ${repo}`
    });
  }

  /**
   * @param {string} id - the issue id.
   * @param {string} label - the GitHub label name to remove.
   * @returns {Promise<void>} resolves once removed.
   * @throws {Error} `could not remove label '<label>' from issue #<id>
   *   on <repo>` on a rejected fetch or non-ok response.
   */
  async removeLabel(id, label) {
    await this._transport.repoRequest(
      ({ repo }) => `/repos/${repo}/issues/${id}/labels/${encodeURIComponent(label)}`,
      {
        method: 'DELETE',
        message: ({ repo }) => `could not remove label '${label}' from issue #${id} on ${repo}`
      }
    );
  }

  /**
   * @param {string} title - the new issue's title.
   * @param {string} body - the new issue's body.
   * @param {string[]} [labels] - label names applied by the same POST
   *   (sent only when non-empty), so the issue is never left partly
   *   labeled.
   * @returns {Promise<object>} the created issue (its `number` is used
   *   by `GithubIssue#create`).
   * @throws {Error} `Error: could not create issue on <repo>` on a
   *   failed request.
   */
  async createIssue(title, body, labels = []) {
    const payload = labels.length > 0 ? { title, body, labels } : { title, body };

    return this._transport.repoRequestJson(({ repo }) => `/repos/${repo}/issues`, {
      method: 'POST',
      body: payload,
      message: ({ repo }) => `Error: could not create issue on ${repo}`
    });
  }

  /**
   * Replaces issue `id`'s title and body (PATCH), mirroring
   * `github_issue_shell.sh`'s `cmd_update` — the response body is
   * discarded. A `title` left `undefined` is omitted from the payload, so
   * the issue's title is not touched.
   * @param {string} id - the issue id.
   * @param {object} fields - the new issue fields.
   * @param {string} [fields.title] - the new issue title; omitted to keep
   *   the current one.
   * @param {string} fields.body - the new issue body.
   * @returns {Promise<void>} resolves once updated.
   * @throws {Error} `Error: could not update issue #<id> on <repo>` on a
   *   rejected fetch or non-ok response.
   */
  async updateIssue(id, { title, body }) {
    await this._transport.repoRequest(({ repo }) => `/repos/${repo}/issues/${id}`, {
      method: 'PATCH',
      body: title === undefined ? { body } : { title, body },
      message: ({ repo }) => `Error: could not update issue #${id} on ${repo}`
    });
  }

  /**
   * Posts `body` as a comment on issue/pull-request `number` — PR
   * comments live under the `issues` REST endpoint too, so this is
   * reused for both.
   * @param {string|number} number - the target issue/pull-request number.
   * @param {string} body - the comment body.
   * @returns {Promise<void>} resolves once the comment is posted.
   * @throws {Error} `Error: could not post comment on pull request
   *   #<number> in <repo>` on a rejected fetch or non-ok response.
   */
  async postComment(number, body) {
    await this._transport.repoRequest(({ repo }) => `/repos/${repo}/issues/${number}/comments`, {
      method: 'POST',
      body: { body },
      message: ({ repo }) => `Error: could not post comment on pull request #${number} in ${repo}`
    });
  }
}

export default IssueClient;
