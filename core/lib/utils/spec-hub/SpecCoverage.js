/** A code fence run, up to three spaces in. */
const FENCE_PATTERN = /^ {0,3}(`{3,}|~{3,})/;

/** An H1 or H2, either of which ends the `## Coverage` section. */
const SECTION_END_PATTERN = /^##? /;

/** The `## Coverage` heading line. */
const COVERAGE_HEADING_PATTERN = /^## +Coverage[ \t]*$/;

/**
 * The section's heading and table header lines, as
 * `docs/agents/architecture/spec-pipeline.md#coverage` shows them.
 */
const TABLE_HEAD = Object.freeze(['## Coverage', '| Fold-map row | Covered by |', '| --- | --- |']);

/** The text a waiver is rendered with. */
const WAIVED_PREFIX = 'waived: ';

/**
 * Pure logic of the split's coverage bookkeeping, as
 * `docs/agents/architecture/spec-pipeline.md#coverage`
 * defines it: which fold-map units are still uncovered, the `## Coverage`
 * table, where that section lives in a body, and the post-push swap of
 * titles for issue numbers. No I/O.
 */
class SpecCoverage {
  /**
   * Whether a coverage entry maps its unit: a non-blank `title` or `waived`.
   * @param {(object|undefined)} entry - the recorded entry.
   * @returns {boolean} true when it does.
   */
  static isMapped(entry) {
    return [entry?.title, entry?.waived].some((value) => typeof value === 'string' && value.trim() !== '');
  }

  /**
   * @param {string[]} units - the fold-map units, in order.
   * @param {{[unit: string]: object}} coverage - the recorded coverage.
   * @returns {string[]} the units neither covered nor waived, in order.
   */
  static gaps(units, coverage) {
    return units.filter((unit) => !SpecCoverage.isMapped(coverage?.[unit]));
  }

  /**
   * Why a value cannot sit in a Markdown table cell.
   * @param {string} what - what the value is, for the message.
   * @param {unknown} value - the candidate.
   * @returns {(string|null)} the reason, or null when it is allowed.
   */
  static cellProblem(what, value) {
    if (typeof value !== 'string' || value.trim() === '') {
      return `${what} must not be blank`;
    }

    return /[|\r\n]/.test(value) ? `${what} must not contain '|' or a newline` : null;
  }

  /**
   * The `## Coverage` section, in the shape
   * `docs/agents/architecture/spec-pipeline.md#coverage` shows, in
   * fold-map order.
   * @param {string[]} units - the fold-map units, in order.
   * @param {{[unit: string]: {title: (string|undefined), waived: (string|undefined)}}} coverage - the
   *   recorded coverage; every unit must be mapped.
   * @returns {string[]} the section's lines.
   */
  static table(units, coverage) {
    const rows = units.map((unit) => {
      const { title, waived } = coverage[unit];
      const covered = SpecCoverage.isMapped({ title }) ? title.trim() : `${WAIVED_PREFIX}${waived.trim()}`;

      return `| ${unit} | ${covered} |`;
    });

    return [...TABLE_HEAD, ...rows];
  }

  /**
   * Replace the body's `## Coverage` section (up to the next `#`/`##`
   * heading) with `section`, or append it at the end when the body has
   * none. Idempotent.
   * @param {string} body - the parent draft's body.
   * @param {string[]} section - the section's lines.
   * @returns {string} the new body.
   */
  static replaceSection(body, section) {
    const lines = body.split('\n');
    const found = SpecCoverage.locate(lines);

    if (!found) {
      const kept = body.replace(/\s+$/, '');

      return `${kept === '' ? '' : `${kept}\n\n`}${section.join('\n')}\n`;
    }

    const spacer = found.end < lines.length || lines[lines.length - 1] === '' ? [''] : [];

    lines.splice(found.start, found.end - found.start, ...section, ...spacer);

    return lines.join('\n');
  }

  /**
   * Replace the exact title in each `Covered by` cell of the body's
   * `## Coverage` section with `#<id>`. Nothing outside the section is
   * touched.
   * @param {string} body - the live parent body.
   * @param {Array<{title: string, id: string}>} swaps - each new issue's
   *   title and number.
   * @returns {(string|null)} the new body, or null when it has no
   *   `## Coverage` section.
   */
  static resolveTitles(body, swaps) {
    const lines = body.split('\n');
    const found = SpecCoverage.locate(lines);

    if (!found) {
      return null;
    }

    for (let index = found.start + 1; index < found.end; index += 1) {
      lines[index] = SpecCoverage.#swapRow(lines[index], swaps);
    }

    return lines.join('\n');
  }

  /**
   * Where the first `## Coverage` section is, outside fenced code blocks.
   * @param {string[]} lines - the body's lines.
   * @returns {({start: number, end: number}|null)} the heading's line index and
   *   the index of the line after the section, or null.
   */
  static locate(lines) {
    let fence = null;
    let start = null;

    for (const [index, raw] of lines.entries()) {
      const line = raw.replace(/\r$/, '');
      const run = FENCE_PATTERN.exec(line)?.[1];

      if (fence) {
        fence = run && run.startsWith(fence) && line.trim() === run ? null : fence;
      } else if (run) {
        fence = run;
      } else if (start !== null && SECTION_END_PATTERN.test(line)) {
        return { start, end: index };
      } else if (start === null && COVERAGE_HEADING_PATTERN.test(line)) {
        start = index;
      }
    }

    return start === null ? null : { start, end: lines.length };
  }

  /**
   * @param {string} line - a line of the Coverage section.
   * @param {Array<{title: string, id: string}>} swaps - the title swaps.
   * @returns {string} the line, with its `Covered by` cell swapped when it
   *   is exactly one of the titles.
   */
  static #swapRow(line, swaps) {
    const match = /^(\|[^|]*\|)([^|]*)(\|\s*)$/.exec(line);

    if (!match) {
      return line;
    }

    const swap = swaps.find(({ title }) => title === match[2].trim());

    return swap ? `${match[1]} #${swap.id} ${match[3]}` : line;
  }
}

export default SpecCoverage;
