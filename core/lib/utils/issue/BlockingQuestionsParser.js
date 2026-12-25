import FenceScanner from './FenceScanner.js';

/** The heading of the section. */
const SECTION_PATTERN = /^## Blocking questions[ \t]*$/;

/** An H1 or H2 heading: where a section ends. */
const BOUNDARY_PATTERN = /^#{1,2}(?:[ \t]|$)/;

/** Any line that claims to open an entry, well formed or not. */
const ENTRY_CLAIM_PATTERN = /^### Question\b/;

/** A well formed entry heading; captures the stage. */
const ENTRY_PATTERN = /^### Question \d+:[ \t]*(\S.*?)[ \t]*$/;

/** The optional PR line of an entry. */
const PR_PATTERN = /^PR: #(\d+)[ \t]*$/;

/** The line that opens an answer; captures what follows on the same line. */
const ANSWER_PATTERN = /^Answer:(.*)$/;

/**
 * Parses the `## Blocking questions` sections of an issue body. Anything in
 * a section that cannot be parsed throws, so that no user input is ever
 * dropped. Pure string processing.
 */
class BlockingQuestionsParser {
  /** The fixed paragraph that introduces the section. */
  static INTRO = 'Write each answer after its `Answer:` line, then re-queue the issue.';

  /**
   * @param {string} body - the issue body; non-strings are treated as `''`.
   * @returns {{
   *   lines: string[], eol: string, trailingNewline: boolean,
   *   unclosedFence: boolean, ranges: Array<{start: number, end: number}>,
   *   entries: Array<{stage: string, pr: (number|null), question: string,
   *     inline: string, tail: string[]}>
   * }} the body's lines, its section ranges and every entry, in order.
   * @throws {Error} when a section cannot be parsed.
   */
  static parse(body) {
    const text = typeof body === 'string' ? body : '';
    const trailingNewline = text.endsWith('\n');
    const lines = (trailingNewline ? text.slice(0, -1) : text)
      .split('\n')
      .map((line) => line.replace(/\r$/, ''));
    const { outside, openedAt } = FenceScanner.scan(lines);
    const ranges = BlockingQuestionsParser.ranges(lines, outside, SECTION_PATTERN);

    if (openedAt !== null && BlockingQuestionsParser.#fenceHidesSection(lines, ranges, openedAt)) {
      throw new Error('cannot parse the "## Blocking questions" section: unclosed code fence');
    }

    return {
      lines,
      eol: text.includes('\r\n') ? '\r\n' : '\n',
      trailingNewline,
      unclosedFence: openedAt !== null,
      ranges,
      entries: ranges.flatMap((range) => BlockingQuestionsParser.#entries(lines, outside, range))
    };
  }

  /**
   * The line ranges of every section whose heading matches `pattern`.
   * @param {string[]} lines - the body's lines.
   * @param {boolean[]} outside - which lines are outside code fences.
   * @param {RegExp} pattern - the heading to look for.
   * @returns {Array<{start: number, end: number}>} `end` is exclusive: the
   *   next `#`/`##` heading outside a fence, or the end of the body.
   */
  static ranges(lines, outside, pattern) {
    const isBoundary = (line, index) => outside[index] && BOUNDARY_PATTERN.test(line);

    return lines.flatMap((line, start) => {
      if (!outside[start] || !pattern.test(line)) {
        return [];
      }

      const next = lines.findIndex((other, index) => index > start && isBoundary(other, index));

      return [{ start, end: next === -1 ? lines.length : next }];
    });
  }

  /**
   * Whether an unclosed fence reaches into (or swallows) a section.
   * @param {string[]} lines - the body's lines.
   * @param {Array<{start: number, end: number}>} ranges - the sections.
   * @param {number} openedAt - the unclosed fence's opener index.
   * @returns {boolean} true when the section cannot be trusted.
   */
  static #fenceHidesSection(lines, ranges, openedAt) {
    return ranges.some(({ end }) => end > openedAt)
      || lines.slice(openedAt).some((line) => SECTION_PATTERN.test(line));
  }

  /**
   * Parse the entries of one section.
   * @param {string[]} lines - the body's lines.
   * @param {boolean[]} outside - which lines are outside code fences.
   * @param {{start: number, end: number}} range - the section.
   * @returns {Array<object>} the section's entries.
   */
  static #entries(lines, outside, { start, end }) {
    const entries = [];
    const skipBlank = (from) => {
      let index = from;

      while (index < end && (lines[index].trim() === '')) {
        index += 1;
      }
      return index;
    };
    let index = skipBlank(start + 1);

    while (index < end && lines[index].trim() === BlockingQuestionsParser.INTRO) {
      index = skipBlank(index + 1);
    }

    while (index < end) {
      const heading = ENTRY_PATTERN.exec(lines[index]);

      if (!heading) {
        BlockingQuestionsParser.#fail('unexpected text', lines[index]);
      }

      index = skipBlank(index + 1);

      const pr = index < end ? PR_PATTERN.exec(lines[index]) : null;

      index = pr ? skipBlank(index + 1) : index;

      const question = [];

      while (index < end && lines[index].startsWith('>')) {
        question.push(lines[index].replace(/^> ?/, ''));
        index += 1;
      }

      index = skipBlank(index);

      const answer = index < end ? ANSWER_PATTERN.exec(lines[index]) : null;

      if (question.length === 0 || !answer) {
        BlockingQuestionsParser.#fail('missing quoted question or "Answer:" line', heading[0]);
      }

      const from = index + 1;

      index = from;
      while (index < end && !(outside[index] && ENTRY_CLAIM_PATTERN.test(lines[index]))) {
        index += 1;
      }

      entries.push({
        stage: heading[1],
        pr: pr ? Number(pr[1]) : null,
        question: question.join('\n'),
        inline: answer[1],
        tail: BlockingQuestionsParser.trimEnd(lines.slice(from, index))
      });
    }

    return entries;
  }

  /**
   * @param {string[]} lines - some lines.
   * @returns {string[]} the lines without the trailing blank ones.
   */
  static trimEnd(lines) {
    return lines.slice(0, lines.findLastIndex((line) => line.trim() !== '') + 1);
  }

  /**
   * @param {string} reason - what is wrong.
   * @param {string} line - the offending line.
   * @returns {never} always throws.
   * @throws {Error} naming the reason and the line.
   */
  static #fail(reason, line) {
    throw new Error(`cannot parse the "## Blocking questions" section: ${reason}: ${line}`);
  }
}

export default BlockingQuestionsParser;
