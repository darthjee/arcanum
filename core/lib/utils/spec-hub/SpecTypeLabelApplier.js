import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import SpecTypeLabels from './SpecTypeLabels.js';

const defaultExecFileAsync = promisify(execFile);

/**
 * Puts one of the five canonical spec-type labels on an issue,
 * creating the label in the repository when it is missing. Used by the
 * split's post-push step to label a freshly pushed sub-issue.
 *
 * Idempotent: an existing label (matched ignoring case) is reused with
 * its existing spelling and never edited or recoloured, and adding a
 * label an issue already has succeeds in `gh`. The repo's label list is
 * fetched once per instance, so a batch of sub-issues costs a single
 * list call. Unlike `LabelApplicator`, `gh` failures are not swallowed:
 * the caller decides, because its step is re-runnable. Every `gh` call
 * uses an argv array, never a shell.
 */
class SpecTypeLabelApplier {
  /**
   * @param {object} [deps] - injectable collaborators, for testing.
   * @param {Function} [deps.execFileAsync] - promisified `execFile`.
   */
  constructor({ execFileAsync = defaultExecFileAsync } = {}) {
    this._execFileAsync = execFileAsync;
    this._labels = null;
    this._labelsRepo = null;
  }

  /**
   * Apply the label of `type` to `issueId`, creating it when missing.
   * @param {string} issueId - the issue's numeric id.
   * @param {string} type - the type key (e.g. `implementation`).
   * @param {string} repoRef - the `owner/repo` GitHub reference.
   * @returns {Promise<{label: string, created: boolean}>} the label name
   *   used, and whether this call created it.
   * @throws {Error} on an unknown type (before any `gh` call), or when a
   *   `gh` list, create or edit step fails; the message names the step,
   *   the label and the issue.
   */
  async apply(issueId, type, repoRef) {
    const name = SpecTypeLabels.labelFor(type);
    const color = SpecTypeLabels.colorFor(type);
    const labels = await this.#labelsOf(repoRef, name, issueId);
    const existing = labels.find((label) => label.toLowerCase() === name.toLowerCase());
    let label = existing;
    let created = false;

    if (existing === undefined) {
      await this.#run('label create', name, issueId, [
        'label', 'create', name, '-R', repoRef, '--color', color
      ]);
      labels.push(name);
      label = name;
      created = true;
    }

    await this.#run('issue edit', label, issueId, [
      'issue', 'edit', String(issueId), '-R', repoRef, '--add-label', label
    ]);

    return { label, created };
  }

  /**
   * The repo's label names, fetched once per instance and repository.
   * @param {string} repoRef - the `owner/repo` GitHub reference.
   * @param {string} name - the label being applied (for error messages).
   * @param {string} issueId - the issue id (for error messages).
   * @returns {Promise<Array<string>>} the cached label names (mutable).
   */
  async #labelsOf(repoRef, name, issueId) {
    if (this._labels === null || this._labelsRepo !== repoRef) {
      const stdout = await this.#run('label list', name, issueId, [
        'label', 'list', '-R', repoRef, '--limit', '1000', '--json', 'name', '-q', '.[].name'
      ]);

      this._labels = stdout
        .split('\n')
        .map((line) => line.trim())
        .filter((line) => line.length > 0);
      this._labelsRepo = repoRef;
    }

    return this._labels;
  }

  /**
   * Run a `gh` command, rewrapping a failure with the step, label and issue.
   * @param {string} step - the step name (e.g. `label create`).
   * @param {string} label - the label being applied.
   * @param {string} issueId - the issue id.
   * @param {Array<string>} args - the `gh` argument array.
   * @returns {Promise<string>} the command's stdout.
   * @throws {Error} naming the step, the label and the issue.
   */
  async #run(step, label, issueId, args) {
    try {
      const { stdout } = await this._execFileAsync('gh', args);

      return stdout ?? '';
    } catch (error) {
      throw new Error(
        `gh ${step} failed for label "${label}" on issue #${issueId}: ${error.message}`,
        { cause: error }
      );
    }
  }
}

export default SpecTypeLabelApplier;
