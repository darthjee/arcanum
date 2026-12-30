import GuardedIssueBodyPush from '../../services/GuardedIssueBodyPush.js';
import DispatchFailure from '../../utils/errors/DispatchFailure.js';
import GuardedPushFailure from '../../utils/errors/GuardedPushFailure.js';
import Origin from '../../utils/git/Origin.js';
import BlockingQuestionsSection from '../../utils/issue/BlockingQuestions.js';
import IssueClientFactory from '../../utils/github/IssueClientFactory.js';
import IssueText from '../../utils/issue/IssueText.js';

const WRITE_USAGE = 'Usage: blocking-questions-write <repo_path> <issue_id> <questions_json_file>';
const READ_USAGE = 'Usage: blocking-questions-read <repo_path> <issue_id>';
const RESUME_USAGE = 'Usage: blocking-questions-resume <repo_path> <issue_id> [--answers <json_file>]';

const ID_PATTERN = /^[0-9]+$/;

const ANSWERS_FLAG = '--answers';

/**
 * Native-only `blocking-questions-write` / `-read` / `-resume` entrypoints
 * over the `## Blocking questions` section of an issue's live body. No
 * local issue file is read; every push goes through the guarded body push,
 * never allowing the `**Spec hub:**` pointer to change.
 */
class BlockingQuestions {
  /**
   * @param {import('../../context/RepoContext.js').default} repoContext -
   *   the target repo's context (provides `repoPath`).
   * @param {object} [deps] - injectable collaborators, for testing.
   * @param {Origin} [deps.origin] - git-origin resolver.
   * @param {IssueClientFactory} [deps.issueClientFactory] - the issue
   *   client provider.
   * @param {GuardedIssueBodyPush} [deps.guardedPush] - the fetch, guard
   *   and PATCH service.
   * @param {{write: function(string): void}} [deps.stderr] - where the
   *   reason of a failure that still prints to stdout goes.
   */
  constructor(repoContext, {
    origin = new Origin(),
    issueClientFactory = new IssueClientFactory({ origin }),
    guardedPush = new GuardedIssueBodyPush({ origin, issueClientFactory }),
    stderr = process.stderr
  } = {}) {
    this._repoContext = repoContext;
    this._issueClientFactory = issueClientFactory;
    this._guardedPush = guardedPush;
    this._stderr = stderr;
  }

  /**
   * Insert or replace the section with the questions in `file`.
   * @param {string} id - the numeric issue id.
   * @param {string} file - the questions JSON file.
   * @param {...string} rest - nothing; anything is a usage error.
   * @returns {Promise<string>} `QUESTIONS=`, `POINTER=` and `WARNING=` lines.
   * @throws {DispatchFailure} carrying the input questions as `ENTRY=`
   *   lines when the body could not be written.
   * @throws {Error} on a usage error or an invalid questions file.
   */
  async write(id, file, ...rest) {
    if (!ID_PATTERN.test(id ?? '') || !file || rest.length > 0) {
      throw new Error(WRITE_USAGE);
    }

    const questions = BlockingQuestions.#questions(await this.#readJson(file));

    try {
      const result = await this._guardedPush.pushTransform(
        this._repoContext.repoPath, id, (body) => BlockingQuestionsSection.write(body, questions)
      );

      return BlockingQuestions.#output([
        `QUESTIONS=${result.outcome.count}`,
        ...BlockingQuestions.#pushLines(result)
      ]);
    } catch (error) {
      throw this.#failure(error, questions.map(({ stage, question, pr }, index) => ({
        number: index + 1,
        stage: stage.trim(),
        pr: pr ?? null,
        question: question.replace(/\r\n?/g, '\n').trim(),
        answer: '',
        answered: false
      })));
    }
  }

  /**
   * List the section's entries without writing.
   * @param {string} id - the numeric issue id.
   * @param {...string} rest - nothing; anything is a usage error.
   * @returns {Promise<string>} `QUESTIONS=` and one `ENTRY=` line each.
   * @throws {Error} on a usage error, a failed fetch or an unreadable section.
   */
  async read(id, ...rest) {
    if (!ID_PATTERN.test(id ?? '') || rest.length > 0) {
      throw new Error(READ_USAGE);
    }

    const client = this._issueClientFactory.issueClient(this._repoContext.repoPath);
    const entries = BlockingQuestionsSection.list((await client.getIssue(id)).body);

    return BlockingQuestions.#output([
      `QUESTIONS=${entries.length}`,
      ...BlockingQuestions.#entryLines(entries)
    ]);
  }

  /**
   * Move the answered questions to `## Autonomous decisions` and remove
   * the section.
   * @param {string} id - the numeric issue id.
   * @param {...string} flags - nothing, or `--answers <json_file>`.
   * @returns {Promise<string>} `MOVED=`, `UNANSWERED=`, the unanswered
   *   entries and, when pushed, `POINTER=` and `WARNING=` lines.
   * @throws {DispatchFailure} carrying every entry as `ENTRY=` lines when
   *   the push failed.
   * @throws {Error} on a usage error, invalid answers, a failed fetch or
   *   an unreadable section.
   */
  async resume(id, ...flags) {
    const [flag, file] = flags;
    const validFlags = flags.length === 0 || (flags.length === 2 && flag === ANSWERS_FLAG && file);

    if (!ID_PATTERN.test(id ?? '') || !validFlags) {
      throw new Error(RESUME_USAGE);
    }

    const answers = file ? BlockingQuestions.#answers(await this.#readJson(file)) : [];
    let result;

    try {
      result = await this._guardedPush.pushTransform(
        this._repoContext.repoPath, id, (body) => BlockingQuestionsSection.resume(body, answers)
      );
    } catch (error) {
      if (error instanceof GuardedPushFailure) {
        throw this.#failure(error, error.outcome.entries);
      }

      throw error;
    }

    const { entries } = result.outcome;
    const unanswered = entries.filter(({ answered }) => !answered);

    return BlockingQuestions.#output([
      `MOVED=${entries.length - unanswered.length}`,
      `UNANSWERED=${unanswered.length}`,
      ...BlockingQuestions.#entryLines(unanswered),
      ...BlockingQuestions.#pushLines(result)
    ]);
  }

  /**
   * @param {string} file - a local JSON file.
   * @returns {Promise<unknown>} its parsed content.
   * @throws {Error} when the file cannot be read or is not JSON.
   */
  async #readJson(file) {
    const content = await IssueText.readBody(file);

    try {
      return JSON.parse(content);
    } catch {
      throw new Error(`invalid input: not a JSON file: ${file}`);
    }
  }

  /**
   * Report the reason on stderr and build the failure that still prints
   * the entries, so the caller can skip the issue without losing them.
   * @param {Error} error - the failure.
   * @param {object[]} entries - the entries to print.
   * @returns {DispatchFailure} the exit `1` failure.
   */
  #failure(error, entries) {
    this._stderr.write(`arcanum: ${error.message}\n`);

    return new DispatchFailure(BlockingQuestions.#output(BlockingQuestions.#entryLines(entries)));
  }

  /**
   * @param {unknown} input - the parsed questions file.
   * @returns {Array<{stage: string, question: string, pr: (number|undefined)}>} it, validated.
   * @throws {Error} when it is not a non-empty array of valid questions.
   */
  static #questions(input) {
    const isText = (value) => typeof value === 'string' && value.trim() !== '';
    const isValid = (item) => isText(item?.stage)
      && !/[\r\n]/.test(item.stage.trim())
      && isText(item.question)
      && (item.pr === undefined || item.pr === null || BlockingQuestions.#isPositive(item.pr));

    if (!Array.isArray(input) || input.length === 0 || !input.every(isValid)) {
      throw new Error('invalid questions: expected a non-empty array of '
        + '{ "stage": single-line string, "question": string, "pr": number (optional) }');
    }

    return input;
  }

  /**
   * @param {unknown} input - the parsed answers file.
   * @returns {Array<{number: number, answer: string}>} it, validated.
   * @throws {Error} when it is not an array of valid answers.
   */
  static #answers(input) {
    const isValid = (item) => BlockingQuestions.#isPositive(item?.number) && typeof item.answer === 'string';

    if (!Array.isArray(input) || !input.every(isValid)) {
      throw new Error('invalid answers: expected an array of { "number": number, "answer": string }');
    }

    return input;
  }

  /**
   * @param {unknown} value - a value.
   * @returns {boolean} whether it is a positive integer.
   */
  static #isPositive(value) {
    return Number.isInteger(value) && value > 0;
  }

  /**
   * @param {object[]} entries - the entries.
   * @returns {string[]} one `ENTRY=<json>` line each.
   */
  static #entryLines(entries) {
    return entries.map((entry) => `ENTRY=${JSON.stringify(entry)}`);
  }

  /**
   * @param {{pushed: boolean, status: string, warnings: string[]}} result -
   *   a `pushTransform` result.
   * @returns {string[]} its `POINTER=` and `WARNING=` lines, if it pushed.
   */
  static #pushLines({ pushed, status, warnings }) {
    if (!pushed) {
      return [];
    }

    return [`POINTER=${status}`, ...warnings.map((warning) => `WARNING=${warning.replace(/[\r\n]/g, ' ')}`)];
  }

  /**
   * @param {string[]} lines - the output lines.
   * @returns {string} the stdout payload.
   */
  static #output(lines) {
    return lines.map((line) => `${line}\n`).join('');
  }
}

export default BlockingQuestions;
