/** A CommonMark fence opener: up to three spaces, then 3+ backticks or tildes. */
const FENCE_OPEN_PATTERN = /^ {0,3}(`{3,}|~{3,})(.*)$/;

/** A CommonMark fence closer: up to three spaces, a fence run, then only whitespace. */
const FENCE_CLOSE_PATTERN = /^ {0,3}(`{3,}|~{3,})[ \t]*$/;

/**
 * Tracks CommonMark fenced code blocks over the lines of a markdown body,
 * so that line-oriented parsers can ignore fenced content. Pure string
 * processing.
 */
class FenceScanner {
  /**
   * @param {string[]} lines - the body's lines, without terminators.
   * @returns {{outside: boolean[], openedAt: (number|null)}} `outside[i]`
   *   is true when line `i` is neither fenced nor a fence delimiter;
   *   `openedAt` is the opener's index of a fence never closed, else null.
   */
  static scan(lines) {
    const outside = [];
    let fence = null;
    let openedAt = null;

    lines.forEach((line, index) => {
      if (fence) {
        outside.push(false);
        if (FenceScanner.#closesFence(line, fence)) {
          fence = null;
        }
        return;
      }

      fence = FenceScanner.#openFence(line);
      openedAt = fence ? index : openedAt;
      outside.push(!fence);
    });

    return { outside, openedAt: fence ? openedAt : null };
  }

  /**
   * The fence a line opens, if any.
   * @param {string} line - a body line.
   * @returns {(null|{char: string, length: number})} the opened fence.
   */
  static #openFence(line) {
    const opener = FENCE_OPEN_PATTERN.exec(line);

    if (!opener) {
      return null;
    }

    const [, run, info] = opener;
    const char = run[0];

    if (char === '`' && info.includes('`')) {
      return null;
    }

    return { char, length: run.length };
  }

  /**
   * Whether a line closes the given open fence.
   * @param {string} line - a body line.
   * @param {{char: string, length: number}} fence - the open fence.
   * @returns {boolean} true when the line closes the fence.
   */
  static #closesFence(line, fence) {
    const closer = FENCE_CLOSE_PATTERN.exec(line);

    if (!closer) {
      return false;
    }

    const run = closer[1];

    return run[0] === fence.char && run.length >= fence.length;
  }
}

export default FenceScanner;
