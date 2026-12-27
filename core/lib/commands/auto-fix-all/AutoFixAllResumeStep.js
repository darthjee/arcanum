import Issue from '../../services/Issue.js';

const USAGE = 'Usage: auto-fix-all-resume-step <repo_path> <id>';

/** A valid issue id: a positive integer with no leading zero. */
const ID_PATTERN = /^[1-9]\d*$/;

/** The steps the pipeline can start at, one per phase of the `Issue` entity. */
const STEPS = ['enhance', 'discuss', 'plan', 'implement', 'monitor'];

/** The step used when the phase is unknown: nothing is skipped. */
const FALLBACK_STEP = 'enhance';

/**
 * Native-only, read-only `auto-fix-all-resume-step` entrypoint: tells the
 * step `auto-fix-all` should start an issue at, as one `START=<step>`
 * line. The phase comes from the `Issue` entity alone; this command never
 * reads labels or pull requests itself. When the phase cannot be told, a
 * warning goes to stderr and the answer is `START=enhance`.
 */
class AutoFixAllResumeStep {
  /**
   * @param {import('../../context/RepoContext.js').default} repoContext -
   *   the target repo's context.
   * @param {object} [deps] - injectable collaborators, for testing.
   * @param {function(string): {phase: function(): Promise<string>}} [deps.issueFactory] -
   *   builds the `Issue` entity of an id.
   * @param {{write: Function}} [deps.stderr] - the stream the fallback
   *   warning is written to.
   */
  constructor(repoContext, {
    issueFactory = (id) => new Issue({ id, context: repoContext }),
    stderr = process.stderr
  } = {}) {
    this._issueFactory = issueFactory;
    this._stderr = stderr;
  }

  /**
   * @param {string} id - the numeric issue id.
   * @returns {Promise<string>} the `START=<step>` line.
   * @throws {Error} the usage message when the id is missing or is not a
   *   positive integer.
   */
  async run(id) {
    if (!ID_PATTERN.test(id ?? '')) {
      throw new Error(USAGE);
    }

    return `START=${await this._step(id)}\n`;
  }

  /**
   * @param {string} id - the numeric issue id.
   * @returns {Promise<string>} the issue's phase, or the fallback step when
   *   the query fails or answers an unknown value.
   */
  async _step(id) {
    try {
      const phase = await this._issueFactory(id).phase();

      if (STEPS.includes(phase)) {
        return phase;
      }

      return this._fallback(`unknown phase '${phase}' for #${id}`);
    } catch (error) {
      return this._fallback(error.message);
    }
  }

  /**
   * @param {string} reason - why the phase could not be told.
   * @returns {string} the fallback step.
   */
  _fallback(reason) {
    this._stderr.write(`Warning: ${reason}; starting at ${FALLBACK_STEP}\n`);

    return FALLBACK_STEP;
  }
}

export default AutoFixAllResumeStep;
