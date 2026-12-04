import SpecHubPointer from './SpecHubPointer.js';

/** How many characters of a commit sha the verdict shows. */
const SHORT_SHA_LENGTH = 7;

/** Separates the verdicts of several missing parts on the one message line. */
const VERDICT_SEPARATOR = ' | ';

/**
 * Words for a `not_ready` spec resolution: the one-line verdict the
 * resolver's evidence supports. Shared by `spec-resolve` and
 * `spec-dialogue` so the two never word the same contradiction
 * differently. Pure string processing.
 */
class SpecVerdict {
  /**
   * The one-line verdict of a `not_ready` result.
   * @param {object} result - the resolver's result.
   * @param {(string|null)} invalidDetail - what made the pointer invalid.
   * @returns {string} the verdict.
   */
  static message(result, invalidDetail) {
    if (result.reason === 'invalid') {
      const path = result.hub ?? SpecVerdict.#declaredValue(result.source_line);

      return `${SpecVerdict.claim(path)} it is invalid: ${invalidDetail}`;
    }

    return result.missing_parts
      .map((path) => `${SpecVerdict.claim(path)} ${SpecVerdict.verdict(result.evidence[path])}`)
      .join(VERDICT_SEPARATOR);
  }

  /**
   * The contradiction every verdict opens with.
   * @param {string} path - the declared or missing path.
   * @returns {string} the opening.
   */
  static claim(path) {
    return `the issue declares a spec at \`${path}\` and`;
  }

  /**
   * The evidence of one missing path, in words.
   * @param {{history: string, commit: (string|null), renamed_to: (string|null),
   *   folded_into: Array<{file: string}>}} evidence - the path's evidence.
   * @returns {string} the verdict.
   */
  static verdict({ history, commit, renamed_to: renamedTo, folded_into: foldedInto }) {
    const verdicts = [SpecVerdict.#historyVerdict(history, commit, renamedTo)];

    if (foldedInto.length > 0) {
      const files = [...new Set(foldedInto.map(({ file }) => `\`${file}\``))];

      verdicts.push(`content folded into ${files.join(', ')}`);
    }

    return verdicts.join('; ');
  }

  /**
   * What an invalid pointer line declares: its link text when it has one,
   * otherwise the whole value.
   * @param {string} sourceLine - the raw pointer line.
   * @returns {string} the declared value.
   */
  static #declaredValue(sourceLine) {
    const { match } = SpecHubPointer.parse(sourceLine);

    return match.text ?? match.normalized.replace(/^\*\*Spec hub:\*\*\s*/, '');
  }

  /**
   * The history of a missing path, in words.
   * @param {string} history - `none`, `deleted` or `unknown`.
   * @param {(string|null)} commit - the deleting commit.
   * @param {(string|null)} renamedTo - the new hub path.
   * @returns {string} the wording.
   */
  static #historyVerdict(history, commit, renamedTo) {
    if (renamedTo) {
      return `it was renamed to \`${renamedTo}\``;
    }

    if (history === 'deleted') {
      return `it was deleted in \`${commit.slice(0, SHORT_SHA_LENGTH)}\``;
    }

    if (history === 'none') {
      return 'it does not exist; spec generation has not run yet';
    }

    return 'it does not exist; its history is unavailable';
  }
}

export default SpecVerdict;
