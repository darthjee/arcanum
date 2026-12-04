import GithubIssueService from '../../services/GithubIssueService.js';
import Origin from '../../utils/git/Origin.js';
import SpecPushGuard from '../../utils/spec-hub/SpecPushGuard.js';

const USAGE = 'Usage: issue-body-push <repo_path> <issue_id> <body_file> '
  + '[--title <title>] [--allow-pointer-change]';

const ID_PATTERN = /^[0-9]+$/;

const TITLE_FLAG = '--title';

const ALLOW_FLAG = '--allow-pointer-change';

/**
 * Native-only `issue-body-push` entrypoint: PATCHes an issue's body (and,
 * with `--title`, its title) from a local file, after the shared push
 * guard has protected the issue's `**Spec hub:**` pointer. The current
 * body is fetched from GitHub in the same process, so a failed fetch
 * fails closed: nothing is pushed.
 */
class IssueBodyPush {
  /**
   * @param {import('../../context/RepoContext.js').default} repoContext -
   *   the target repo's context (provides `repoPath`).
   * @param {object} [deps] - injectable collaborators, for testing.
   * @param {Origin} [deps.origin] - git-origin resolver.
   * @param {GithubIssueService} [deps.githubIssueService] - the issue
   *   client provider and body reader.
   */
  constructor(repoContext, {
    origin = new Origin(),
    githubIssueService = new GithubIssueService({ origin })
  } = {}) {
    this._repoContext = repoContext;
    this._origin = origin;
    this._githubIssueService = githubIssueService;
  }

  /**
   * Guard and push the body in `file` as issue `id`'s new body.
   * @param {string} id - the numeric issue id.
   * @param {string} file - the local file holding the new body.
   * @param {...string} flags - `--title <title>` and/or
   *   `--allow-pointer-change`, in any order.
   * @returns {Promise<string>} the command's stdout: `Updated issue ...`,
   *   `POINTER=<status>`, then one `WARNING=` line per warning.
   * @throws {Error} on a usage error, an unreadable file, a failed fetch
   *   or PATCH, or a changed pointer without `--allow-pointer-change`;
   *   nothing is pushed in any of these cases.
   */
  async run(id, file, ...flags) {
    const options = IssueBodyPush.#parse(id, file, flags);
    const { repoPath } = this._repoContext;
    const newBody = await this._githubIssueService.readBody(file);
    const client = this._githubIssueService.issueClient(repoPath);
    const current = await client.getIssue(id);
    const { body, status, warnings } = SpecPushGuard.check(
      typeof current.body === 'string' ? current.body : '',
      newBody,
      { allowChange: options.allowChange }
    );
    const { repo } = await this._origin.resolve(repoPath);

    await client.updateIssue(id, { title: options.title, body });

    const lines = [`Updated issue #${id} on ${repo}`, `POINTER=${status}`]
      .concat(warnings.map((warning) => `WARNING=${warning.replace(/[\r\n]/g, ' ')}`));

    return `${lines.join('\n')}\n`;
  }

  /**
   * Validate the arguments and read the flags.
   * @param {string} id - the issue id.
   * @param {string} file - the body file.
   * @param {string[]} flags - the trailing flags.
   * @returns {{title: (string|undefined), allowChange: boolean}} the options.
   * @throws {Error} the usage message on any invalid argument.
   */
  static #parse(id, file, flags) {
    if (!ID_PATTERN.test(id ?? '') || !file) {
      throw new Error(USAGE);
    }

    const options = { title: undefined, allowChange: false };
    const rest = [...flags];

    while (rest.length > 0) {
      const flag = rest.shift();

      if (flag === ALLOW_FLAG) {
        options.allowChange = true;
      } else if (flag === TITLE_FLAG && rest.length > 0) {
        options.title = rest.shift();
      } else {
        throw new Error(USAGE);
      }
    }

    return options;
  }
}

export default IssueBodyPush;
