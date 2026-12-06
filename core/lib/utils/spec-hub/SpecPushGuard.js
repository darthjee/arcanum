import SpecHubPointer from './SpecHubPointer.js';

/**
 * Pure push guard for the `**Spec hub:**` pointer, as
 * `docs/agents/architecture/spec-pipeline.md#push-guard` defines it:
 * given the body currently on GitHub and the body about to replace it, decide
 * whether the new body may be pushed as is, must get the pointer back, or
 * is refused. No I/O: the parser is `SpecHubPointer`, the same one the
 * resolver uses, so the two cannot drift.
 */
class SpecPushGuard {
  /**
   * Guard a body rewrite.
   * @param {string} currentBody - the body currently on GitHub.
   * @param {string} newBody - the body about to be pushed.
   * @param {object} [options] - options.
   * @param {boolean} [options.allowChange] - whether a changed pointer may
   *   pass (`--allow-pointer-change`). Never permits a removal.
   * @returns {{body: string, status: string, warnings: string[]}} the body
   *   to push, the `POINTER=` status (`absent`, `unchanged`, `added`,
   *   `reinserted` or `changed`) and the warnings to report.
   * @throws {Error} when the pointer changed and `allowChange` is not set.
   */
  static check(currentBody, newBody, { allowChange = false } = {}) {
    const current = SpecHubPointer.parse(currentBody).match;
    const next = SpecHubPointer.parse(newBody).match;

    if (!current) {
      return next ? SpecPushGuard.#added(newBody, next) : { body: newBody, status: 'absent', warnings: [] };
    }

    if (!next) {
      return SpecPushGuard.#reinserted(newBody, current);
    }

    if (next.normalized === current.normalized) {
      return SpecPushGuard.#kept(newBody, next);
    }

    if (!allowChange) {
      throw new Error(SpecPushGuard.#refusal(current, next));
    }

    return { body: newBody, status: 'changed', warnings: [] };
  }

  /**
   * The outcome of a body that adds a pointer to a pointer-less issue.
   * @param {string} body - the new body.
   * @param {{normalized: string}} next - the new body's pointer.
   * @returns {{body: string, status: string, warnings: string[]}} the outcome.
   */
  static #added(body, next) {
    return {
      body,
      status: 'added',
      warnings: [`the issue had no Spec hub pointer; the new body adds one: ${next.normalized}`]
    };
  }

  /**
   * The outcome of a body that dropped (or fenced away) the pointer: its
   * original line goes back at the canonical spot.
   * @param {string} body - the new body.
   * @param {{sourceLine: string}} current - the current body's pointer.
   * @returns {{body: string, status: string, warnings: string[]}} the outcome.
   */
  static #reinserted(body, current) {
    const line = current.sourceLine.replace(/\r$/, '');

    return {
      body: SpecHubPointer.insert(body, line),
      status: 'reinserted',
      warnings: [`the new body dropped the Spec hub pointer; re-inserted at the canonical spot: ${line}`]
    };
  }

  /**
   * The outcome of a body that keeps the pointer verbatim; never relocated.
   * @param {string} body - the new body.
   * @param {{canonical: boolean, normalized: string}} next - the pointer in the new body.
   * @returns {{body: string, status: string, warnings: string[]}} the outcome.
   */
  static #kept(body, next) {
    const warnings = next.canonical
      ? []
      : [`the Spec hub pointer is not at the canonical spot (first line, or right after the title): ${next.normalized}`];

    return { body, status: 'unchanged', warnings };
  }

  /**
   * The refusal message for a changed pointer.
   * @param {{normalized: string}} current - the current pointer.
   * @param {{normalized: string}} next - the new pointer.
   * @returns {string} the message.
   */
  static #refusal(current, next) {
    return 'refusing to push: the Spec hub pointer would change '
      + `from \`${current.normalized}\` to \`${next.normalized}\`; `
      + 'keep the line verbatim or pass --allow-pointer-change';
  }
}

export default SpecPushGuard;
