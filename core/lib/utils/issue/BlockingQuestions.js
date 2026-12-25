import BlockingQuestionsParser from './BlockingQuestionsParser.js';
import FenceScanner from './FenceScanner.js';

/** The heading of the decisions section. */
const DECISIONS_HEADING = '## Autonomous decisions';

/** Matches the decisions heading. */
const DECISIONS_PATTERN = /^## Autonomous decisions[ \t]*$/;

/**
 * The `write`, `list` and `resume` transforms over the
 * `## Blocking questions` section of an issue body. Pure string
 * processing: line endings and the final newline are preserved, and lines
 * outside the touched sections are left alone.
 */
class BlockingQuestions {
  /**
   * Insert or replace the section, merging duplicated ones. The answer of
   * an unchanged question is retained, and an answered entry absent from
   * `questions` stays.
   * @param {string} body - the issue body.
   * @param {Array<{stage: string, question: string, pr: (number|undefined)}>} questions - the
   *   questions, already validated.
   * @returns {{body: string, count: number}} the new body and its entry count.
   * @throws {Error} when the body cannot be parsed.
   */
  static write(body, questions) {
    const parsed = BlockingQuestionsParser.parse(body);

    if (parsed.unclosedFence) {
      throw new Error('cannot write the "## Blocking questions" section: unclosed code fence');
    }

    const entries = BlockingQuestions.#mergeQuestions(parsed.entries, questions);

    return {
      body: BlockingQuestions.#serialize(
        parsed,
        BlockingQuestions.#replaceSections(parsed, BlockingQuestions.#render(entries))
      ),
      count: entries.length
    };
  }

  /**
   * @param {string} body - the issue body.
   * @returns {Array<{number: number, stage: string, pr: (number|null),
   *   question: string, answer: string, answered: boolean}>} the entries.
   * @throws {Error} when the body cannot be parsed.
   */
  static list(body) {
    return BlockingQuestionsParser.parse(body).entries.map(BlockingQuestions.#describe);
  }

  /**
   * Move the answered entries to `## Autonomous decisions` and remove the
   * section. `answers` only fill entries whose answer is blank.
   * @param {string} body - the issue body.
   * @param {Array<{number: number, answer: string}>} [answers] - answers
   *   found elsewhere, keyed by the entry number `list` reports.
   * @returns {{body: string, changed: boolean, entries: Array<object>}} the
   *   new body, whether there was a section, and every entry as resolved.
   * @throws {Error} when the body cannot be parsed or a number is unknown.
   */
  static resume(body, answers = []) {
    const parsed = BlockingQuestionsParser.parse(body);

    if (parsed.unclosedFence && parsed.ranges.length > 0) {
      throw new Error('cannot resume the "## Blocking questions" section: unclosed code fence');
    }

    const entries = parsed.entries.map(BlockingQuestions.#describe);

    answers.forEach(({ number, answer }) => {
      const entry = entries[number - 1];

      if (!entry) {
        throw new Error(`invalid answers: unknown entry number ${number}`);
      }

      if (!entry.answered) {
        entry.answer = BlockingQuestions.#answerText(answer.replace(/\r\n?/g, '\n').split('\n'));
        entry.answered = entry.answer !== '';
      }
    });

    if (parsed.ranges.length === 0) {
      return { body, changed: false, entries };
    }

    const lines = BlockingQuestions.#appendDecisions(
      BlockingQuestions.#replaceSections(parsed, []),
      entries.filter(({ answered }) => answered)
    );

    return { body: BlockingQuestions.#serialize(parsed, lines), changed: true, entries };
  }

  /**
   * @param {object} entry - a parsed entry.
   * @param {number} index - its position.
   * @returns {object} the entry as reported to callers.
   */
  static #describe(entry, index) {
    const { stage, pr, question, inline, tail } = entry;
    const answer = BlockingQuestions.#answerText([inline.trim(), ...tail]);

    return { number: index + 1, stage, pr, question, answer, answered: answer !== '' };
  }

  /**
   * @param {string[]} lines - the lines of an answer.
   * @returns {string} them joined, without surrounding blank lines.
   */
  static #answerText(lines) {
    const trimmed = BlockingQuestionsParser.trimEnd(lines);

    return trimmed.slice(trimmed.findIndex((line) => line.trim() !== '')).join('\n');
  }

  /**
   * @param {string} question - a question.
   * @returns {string} it with LF line endings and trimmed.
   */
  static #normalize(question) {
    return question.replace(/\r\n?/g, '\n').trim();
  }

  /**
   * The entries to render for a new set of questions.
   * @param {Array<object>} existing - the parsed entries.
   * @param {Array<object>} questions - the new questions.
   * @returns {Array<object>} the new entries, then the answered ones kept.
   */
  static #mergeQuestions(existing, questions) {
    const answered = existing.filter((entry, index) => BlockingQuestions.#describe(entry, index).answered);
    const fresh = questions.map(({ stage, question, pr }) => {
      const text = BlockingQuestions.#normalize(question);
      const found = answered.findIndex((entry) => BlockingQuestions.#normalize(entry.question) === text);
      const [previous] = found === -1 ? [] : answered.splice(found, 1);

      return {
        stage: stage.trim(),
        pr: pr ?? null,
        question: text,
        inline: previous?.inline ?? '',
        tail: previous?.tail ?? []
      };
    });

    return [...fresh, ...answered];
  }

  /**
   * @param {{pr: (number|null), question: string}} entry - an entry.
   * @returns {string[]} its PR line (if any) and quoted question.
   */
  static #quoted({ pr, question }) {
    const quoted = question.split('\n').map((line) => (line === '' ? '>' : `> ${line}`));

    return pr === null ? quoted : [`PR: #${pr}`, '', ...quoted];
  }

  /**
   * @param {Array<object>} entries - the entries of the section.
   * @returns {string[]} the section's lines.
   */
  static #render(entries) {
    return [
      '## Blocking questions',
      '',
      BlockingQuestionsParser.INTRO,
      ...entries.flatMap((entry, index) => [
        '',
        `### Question ${index + 1}: ${entry.stage}`,
        '',
        ...BlockingQuestions.#quoted(entry),
        '',
        `Answer:${entry.inline}`,
        ...entry.tail
      ])
    ];
  }

  /**
   * Put `replacement` where the first section is (at the end when there is
   * none) and drop every other section.
   * @param {object} parsed - the parse result.
   * @param {string[]} replacement - the new section's lines, possibly none.
   * @returns {string[]} the new body's lines.
   */
  static #replaceSections(parsed, replacement) {
    const { lines, ranges } = parsed;
    const starts = [0, ...ranges.map(({ end }) => end)];
    const ends = [...ranges.map(({ start }) => start), lines.length];
    const [head, ...rest] = starts.map((start, index) => lines.slice(start, ends[index]));

    return BlockingQuestions.#join([head, replacement, ...rest]);
  }

  /**
   * Append the answered entries to the decisions section, creating it at
   * the end of the body when missing.
   * @param {string[]} lines - the body's lines.
   * @param {Array<object>} answered - the answered entries.
   * @returns {string[]} the new lines.
   */
  static #appendDecisions(lines, answered) {
    if (answered.length === 0) {
      return lines;
    }

    const blocks = answered.map((entry) => [
      `### Answered: ${entry.stage}`,
      '',
      ...BlockingQuestions.#quoted(entry),
      '',
      ...entry.answer.split('\n')
    ]);
    const { outside } = FenceScanner.scan(lines);
    const [section] = BlockingQuestionsParser.ranges(lines, outside, DECISIONS_PATTERN);

    if (!section) {
      return BlockingQuestions.#join([lines, [DECISIONS_HEADING], ...blocks]);
    }

    return BlockingQuestions.#join([lines.slice(0, section.end), ...blocks, lines.slice(section.end)]);
  }

  /**
   * Join chunks of lines with exactly one blank line between them.
   * @param {string[][]} chunks - the chunks, possibly empty.
   * @returns {string[]} the joined lines.
   */
  static #join(chunks) {
    return chunks
      .map((chunk, index) => {
        const from = index === 0 ? 0 : chunk.findIndex((line) => line.trim() !== '');

        return BlockingQuestionsParser.trimEnd(chunk.slice(Math.max(from, 0)));
      })
      .filter((chunk) => chunk.length > 0)
      .flatMap((chunk, index) => (index === 0 ? chunk : ['', ...chunk]));
  }

  /**
   * @param {{eol: string, trailingNewline: boolean}} format - the original
   *   body's line endings.
   * @param {string[]} lines - the new lines.
   * @returns {string} the body.
   */
  static #serialize({ eol, trailingNewline }, lines) {
    return `${lines.join(eol)}${trailingNewline ? eol : ''}`;
  }
}

export default BlockingQuestions;
