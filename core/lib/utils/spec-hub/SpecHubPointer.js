/**
 * The literal key that opens a canonical spec-hub pointer line.
 * @type {string}
 */
const KEY = '**Spec hub:** ';

/** Matches a pointer line: the key at column 0, case-sensitive. */
const KEY_PATTERN = /^\*\*Spec hub:\*\* /;

/**
 * A value that starts with a `[text](target)` link. The value is exactly
 * one link (`^\[([^\]]+)\]\(([^)\s]+)\)$`) when this match spans all of
 * it; anything left over is trailing text.
 */
const LINK_PREFIX_PATTERN = /^\[([^\]]+)\]\(([^)\s]+)\)/;

/** The two hub shapes; `<topic>` is kebab-case. */
const HUB_PATTERN = /^docs\/agents\/specs\/[a-z0-9]+(?:-[a-z0-9]+)*(?:\.md|\/specs\.md)$/;

/** The allowlist root every hub path must live under. */
const SPECS_ROOT = 'docs/agents/specs/';

/** A CommonMark fence opener: up to three spaces, then 3+ backticks or tildes. */
const FENCE_OPEN_PATTERN = /^ {0,3}(`{3,}|~{3,})(.*)$/;

/** A CommonMark fence closer: up to three spaces, a fence run, then only whitespace. */
const FENCE_CLOSE_PATTERN = /^ {0,3}(`{3,}|~{3,})[ \t]*$/;

/** An ATX H1 line. */
const H1_PATTERN = /^# /;

/**
 * Parses, validates and places the canonical `**Spec hub:**` pointer of
 * an issue body, as
 * `docs/agents/architecture/spec-pipeline.md#issue-to-spec-pointer`
 * defines it. Pure string processing: no file system, git or network
 * access. Shared by the spec resolver and the push guard so the two
 * cannot drift.
 */
class SpecHubPointer {
  /**
   * Find the first pointer line of `body` (outside fenced code blocks),
   * classify it, and report later pointer lines and the canonical spot.
   * Returns facts, never warning messages.
   * @param {string} body - the issue body; non-strings are treated as `''`.
   * @returns {{
   *   match: (null|{index: number, sourceLine: string, normalized: string,
   *     text: (string|null), target: (string|null), hub: (string|null),
   *     valid: boolean, reason: (string|null), canonical: boolean}),
   *   extra: Array<{index: number, sourceLine: string}>,
   *   canonicalIndex: (number|null)
   * }} the parse result.
   */
  static parse(body) {
    const lines = SpecHubPointer.#lines(body);
    const canonicalIndex = SpecHubPointer.#canonicalIndex(lines);
    const matches = SpecHubPointer.#matchIndexes(lines);

    if (matches.length === 0) {
      return { match: null, extra: [], canonicalIndex };
    }

    const [first, ...rest] = matches;
    const sourceLine = lines[first];
    const normalized = sourceLine.trimEnd();
    const classified = SpecHubPointer.#classify(normalized.slice(KEY.length));

    return {
      match: {
        index: first,
        sourceLine,
        normalized,
        ...classified,
        canonical: first === canonicalIndex
      },
      extra: rest.map((index) => ({ index, sourceLine: lines[index] })),
      canonicalIndex
    };
  }

  /**
   * @param {string} hubPath - a candidate repo-relative hub path.
   * @returns {boolean} whether it has the canonical hub shape:
   *   `docs/agents/specs/<topic>.md` or `docs/agents/specs/<topic>/specs.md`.
   */
  static isHubPath(hubPath) {
    return typeof hubPath === 'string' && HUB_PATTERN.test(hubPath);
  }

  /**
   * Build the canonical pointer line for a hub path.
   * @param {string} hubPath - the repo-relative hub path.
   * @returns {string} `**Spec hub:** [hubPath](hubPath)`.
   * @throws {Error} when `hubPath` is not a valid hub path.
   */
  static format(hubPath) {
    const line = `${KEY}[${hubPath}](${hubPath})`;
    const { valid, reason } = SpecHubPointer.#classify(line.slice(KEY.length));

    if (!valid) {
      throw new Error(`Invalid spec hub path "${hubPath}": ${reason}`);
    }

    return line;
  }

  /**
   * Place `line` at the canonical spot of `body`, followed by a blank line
   * when content follows it. Keeps the body's line endings (`\r\n` when the
   * body uses them). Never inspects existing pointer lines: whether to
   * insert is the caller's decision.
   * @param {string} body - the issue body; non-strings are treated as `''`.
   * @param {string} line - the line to insert (usually from `format`).
   * @returns {string} the body with `line` inserted.
   */
  static insert(body, line) {
    const text = SpecHubPointer.#text(body);
    const lines = SpecHubPointer.#lines(text);
    const first = SpecHubPointer.#nextNonBlank(lines, 0);

    if (first === null) {
      return line;
    }

    const crlf = text.includes('\r\n');
    const eol = crlf ? '\r\n' : '\n';
    const canonicalIndex = SpecHubPointer.#canonicalIndex(lines);

    if (canonicalIndex === null) {
      const head = lines.slice(0, first + 1).join(eol);

      return `${head}${eol}${eol}${line}${text.endsWith('\n') ? eol : ''}`;
    }

    const rawLines = text.split('\n');
    const cr = crlf ? '\r' : '';

    rawLines.splice(canonicalIndex, 0, `${line}${cr}`, cr);

    return rawLines.join('\n');
  }

  /**
   * Coerce a body to a string.
   * @param {unknown} body - the issue body.
   * @returns {string} the body, or `''` for non-strings.
   */
  static #text(body) {
    return typeof body === 'string' ? body : '';
  }

  /**
   * Split a body into lines, stripping one trailing `\r` from each.
   * @param {unknown} body - the issue body.
   * @returns {string[]} the body's lines without their terminators.
   */
  static #lines(body) {
    return SpecHubPointer.#text(body)
      .split('\n')
      .map((line) => (line.endsWith('\r') ? line.slice(0, -1) : line));
  }

  /**
   * Indexes of every pointer line outside fenced code blocks, in order.
   * @param {string[]} lines - the body's lines.
   * @returns {number[]} the matching line indexes.
   */
  static #matchIndexes(lines) {
    const indexes = [];
    let fence = null;

    lines.forEach((line, index) => {
      if (fence) {
        if (SpecHubPointer.#closesFence(line, fence)) {
          fence = null;
        }
        return;
      }

      fence = SpecHubPointer.#openFence(line);
      if (!fence && KEY_PATTERN.test(line)) {
        indexes.push(index);
      }
    });

    return indexes;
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

  /**
   * Classify a pointer value (the normalized line after the key).
   * @param {string} value - the pointer value.
   * @returns {{text: (string|null), target: (string|null), hub: (string|null),
   *   valid: boolean, reason: (string|null)}} the classification.
   */
  static #classify(value) {
    const link = LINK_PREFIX_PATTERN.exec(value);

    if (!link) {
      return SpecHubPointer.#invalid(null, null, 'malformed_link');
    }

    const [whole, text, target] = link;
    const reason = SpecHubPointer.#reason(value, whole, text, target);

    if (reason) {
      return SpecHubPointer.#invalid(text, target, reason);
    }

    return { text, target, hub: text, valid: true, reason: null };
  }

  /**
   * The first failing rule for a parsed link, or null when it is a valid hub.
   * @param {string} value - the whole pointer value.
   * @param {string} whole - the matched link prefix.
   * @param {string} text - the link text.
   * @param {string} target - the link target.
   * @returns {(string|null)} the reason, or null.
   */
  static #reason(value, whole, text, target) {
    if (whole !== value) {
      return 'trailing_text';
    }
    if (target.startsWith('<')) {
      return 'malformed_link';
    }
    if (text !== target) {
      return 'text_target_mismatch';
    }
    if (SpecHubPointer.#outsideAllowlist(text)) {
      return 'outside_allowlist';
    }
    if (!HUB_PATTERN.test(text)) {
      return 'not_hub_shape';
    }
    return null;
  }

  /**
   * Whether a path escapes or is not canonical under the allowlist root.
   * @param {string} path - the hub path.
   * @returns {boolean} true when the path is rejected by the allowlist.
   */
  static #outsideAllowlist(path) {
    return !path.startsWith(SPECS_ROOT)
      || path.includes('..')
      || path.includes('./')
      || path.includes('//')
      || path.endsWith('/');
  }

  /**
   * Build an invalid classification.
   * @param {(string|null)} text - the link text.
   * @param {(string|null)} target - the link target.
   * @param {string} reason - the failing rule.
   * @returns {{text: (string|null), target: (string|null), hub: null,
   *   valid: boolean, reason: string}} the classification.
   */
  static #invalid(text, target, reason) {
    return { text, target, hub: null, valid: false, reason };
  }

  /**
   * Index of the canonical pointer spot: the first non-blank line, or the
   * first non-blank line after an opening ATX H1. Fences are ignored.
   * @param {string[]} lines - the body's lines.
   * @returns {(number|null)} the index, or null when there is none.
   */
  static #canonicalIndex(lines) {
    const first = SpecHubPointer.#nextNonBlank(lines, 0);

    if (first === null || !H1_PATTERN.test(lines[first])) {
      return first;
    }

    return SpecHubPointer.#nextNonBlank(lines, first + 1);
  }

  /**
   * Index of the first non-blank line at or after `from`.
   * @param {string[]} lines - the body's lines.
   * @param {number} from - the starting index.
   * @returns {(number|null)} the index, or null when there is none.
   */
  static #nextNonBlank(lines, from) {
    for (let index = from; index < lines.length; index += 1) {
      if (lines[index].trim() !== '') {
        return index;
      }
    }
    return null;
  }
}

export default SpecHubPointer;
