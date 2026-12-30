import GuardedPushFailure from '../utils/errors/GuardedPushFailure.js';
import Origin from '../utils/git/Origin.js';
import SpecHubPointer from '../utils/spec-hub/SpecHubPointer.js';
import SpecPushGuard from '../utils/spec-hub/SpecPushGuard.js';
import IssueClientFactory from '../utils/github/IssueClientFactory.js';

/**
 * The fetch, guard and PATCH core of a guarded issue-body push: reads the
 * issue's live body from GitHub, runs the shared push guard against the
 * new body, and PATCHes the guarded result. The fetch happens in the same
 * process, so a failed fetch fails closed: nothing is pushed. Shared by
 * `issue-body-push` and `spec-dialogue`, so both rewrite bodies through
 * the one guard.
 */
class GuardedIssueBodyPush {
  /**
   * @param {object} [deps] - injectable collaborators, for testing.
   * @param {Origin} [deps.origin] - git-origin resolver.
   * @param {IssueClientFactory} [deps.issueClientFactory] - the issue
   *   client provider.
   */
  constructor({
    origin = new Origin(),
    issueClientFactory = new IssueClientFactory({ origin })
  } = {}) {
    this._origin = origin;
    this._issueClientFactory = issueClientFactory;
  }

  /**
   * Guard `newBody` against the issue's live body and PATCH it.
   * @param {string} repoPath - the target repo's local checkout path.
   * @param {string} id - the numeric issue id.
   * @param {string} newBody - the body about to replace the current one.
   * @param {object} [options] - options.
   * @param {boolean} [options.allowChange] - whether a changed pointer may
   *   pass. Never permits a removal.
   * @param {string} [options.title] - a new title to PATCH with the body.
   * @returns {Promise<{repo: string, status: string, warnings: string[]}>}
   *   the repo pushed to, the `POINTER=` status and the guard's warnings.
   * @throws {Error} when the fetch or PATCH fails, or the guard refuses;
   *   nothing is pushed in any of these cases.
   */
  async push(repoPath, id, newBody, options = {}) {
    const client = this._issueClientFactory.issueClient(repoPath);
    const current = await client.getIssue(id);

    return this.#guardAndPatch(client, repoPath, id, GuardedIssueBodyPush.#text(current.body), newBody, options);
  }

  /**
   * Point the issue at `hubPath`: the issue's live body gets its pointer
   * line replaced (Fix, Repoint) or added (Add the pointer) at the
   * canonical spot, and the result is guarded and PATCHed.
   * @param {string} repoPath - the target repo's local checkout path.
   * @param {string} id - the numeric issue id.
   * @param {string} hubPath - the repo-relative hub path.
   * @param {object} [options] - the same options as `push`.
   * @returns {Promise<{repo: string, status: string, warnings: string[]}>}
   *   the same result as `push`.
   * @throws {Error} on an invalid hub path, a failed fetch or PATCH, or a
   *   guard refusal.
   */
  async pushPointer(repoPath, id, hubPath, options = {}) {
    const line = SpecHubPointer.format(hubPath);
    const client = this._issueClientFactory.issueClient(repoPath);
    const current = GuardedIssueBodyPush.#text((await client.getIssue(id)).body);

    return this.#guardAndPatch(
      client, repoPath, id, current, GuardedIssueBodyPush.withPointer(current, line), options
    );
  }

  /**
   * Rewrite the issue's live body: fetch it once, apply `transform`, guard
   * the result against that same fetched body and PATCH it. A changed
   * pointer is never allowed and the title is not sent.
   * @param {string} repoPath - the target repo's local checkout path.
   * @param {string} id - the numeric issue id.
   * @param {function(string): {body: string, changed: (boolean|undefined)}} transform -
   *   turns the live body into the new one; `changed: false` skips the
   *   PATCH. Whatever else it returns is handed back as `outcome`.
   * @returns {Promise<{pushed: boolean, outcome: object, repo: (string|undefined),
   *   status: (string|undefined), warnings: (string[]|undefined)}>} whether
   *   it pushed, the transform's result and, when pushed, `push`'s result.
   * @throws {GuardedPushFailure} when the guard or the PATCH fails after a
   *   successful transform; it carries the transform's result as `outcome`.
   * @throws {Error} the fetch's or the transform's own error, unwrapped.
   */
  async pushTransform(repoPath, id, transform) {
    const client = this._issueClientFactory.issueClient(repoPath);
    const current = GuardedIssueBodyPush.#text((await client.getIssue(id)).body);
    const outcome = transform(current);

    if (outcome.changed === false) {
      return { pushed: false, outcome };
    }

    try {
      const result = await this.#guardAndPatch(client, repoPath, id, current, outcome.body, {});

      return { pushed: true, outcome, ...result };
    } catch (error) {
      throw new GuardedPushFailure(error, outcome);
    }
  }

  /**
   * Place `line` at the canonical spot of `body`, after removing the
   * pointer line the body already has, if any.
   * @param {string} body - the issue body.
   * @param {string} line - the canonical pointer line.
   * @returns {string} the rewritten body.
   */
  static withPointer(body, line) {
    const { match } = SpecHubPointer.parse(body);

    if (!match) {
      return SpecHubPointer.insert(body, line);
    }

    const rawLines = body.split('\n');

    rawLines.splice(match.index, 1);

    // Dropping the line must not leave two blank lines (or a blank first
    // line) where it was.
    if (rawLines[match.index]?.trim() === '' && (match.index === 0 || rawLines[match.index - 1].trim() === '')) {
      rawLines.splice(match.index, 1);
    }

    return SpecHubPointer.insert(rawLines.join('\n'), line);
  }

  /**
   * Run the guard and PATCH its result.
   * @param {object} client - the issue client.
   * @param {string} repoPath - the target repo's local checkout path.
   * @param {string} id - the issue id.
   * @param {string} current - the live body.
   * @param {string} newBody - the body about to replace it.
   * @param {{allowChange: (boolean|undefined), title: (string|undefined)}} options - options.
   * @returns {Promise<{repo: string, status: string, warnings: string[]}>} the outcome.
   */
  async #guardAndPatch(client, repoPath, id, current, newBody, { allowChange, title }) {
    const { body, status, warnings } = SpecPushGuard.check(current, newBody, { allowChange });
    const { repo } = await this._origin.resolve(repoPath);

    await client.updateIssue(id, { title, body });

    return { repo, status, warnings };
  }

  /**
   * Coerce a body to a string.
   * @param {unknown} body - the issue body.
   * @returns {string} the body, or `''` for non-strings.
   */
  static #text(body) {
    return typeof body === 'string' ? body : '';
  }
}

export default GuardedIssueBodyPush;
