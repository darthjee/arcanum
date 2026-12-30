/** A code fence run, up to three spaces in. */
const FENCE_PATTERN = /^ {0,3}(`{3,}|~{3,})/;

/** An ATX H1 or H2 heading line. */
const SECTION_HEADING_PATTERN = /^##? /;

/** An ATX H1 line; the first group is its text. */
const H1_PATTERN = /^# +(.*)$/;

/** Matches a `## Parts` heading line. */
const PARTS_HEADING_PATTERN = /^## +Parts[ \t]*$/;

/** An inline Markdown link; the first group is everything between the parentheses. */
const INLINE_LINK_PATTERN = /\[(?:[^[\]]|\[[^\]]*\])*\]\(([^)]*)\)/g;

/** The `## Fold map` heading line. */
const FOLD_MAP_HEADING_PATTERN = /^## +Fold map[ \t]*$/;

/** The `- **Status:** <value>` bullet. */
const STATUS_PATTERN = /^- \*\*Status:\*\* *(.*?)[ \t]*$/;

/** The `- **Folded by:** <value>` bullet. */
const FOLDED_BY_PATTERN = /^- \*\*Folded by:\*\* *(.*?)[ \t]*$/;

/** A bare fold issue reference: `#` and digits only. */
const FOLD_ISSUE_PATTERN = /^#([1-9]\d*)$/;

/** A Markdown table separator row. */
const SEPARATOR_PATTERN = /^\|?[ \t]*:?-+:?[ \t]*(\|[ \t]*:?-+:?[ \t]*)*\|?$/;

/**
 * Pure parser over a spec hub's text: its `Status`, `Folded by` and
 * `Fold map`, as `docs/agents/specs.md` defines the hub contract. It never
 * reads a file; callers pass the text of the hub the resolver returned.
 * Fenced code blocks are ignored, the same way `SpecResolver` does.
 */
class SpecHubMetadata {
  /**
   * @param {string} text - the hub's text.
   * @returns {{status: (string|null), foldedBy: (string|null),
   *   foldMap: Array<{unit: string, destination: string, drop: boolean}>}}
   *   the parsed metadata.
   */
  static parse(text) {
    const lines = SpecHubMetadata.unfencedLines(text);
    const status = SpecHubMetadata.#bullet(lines, STATUS_PATTERN);
    const foldedBy = SpecHubMetadata.#bullet(lines, FOLDED_BY_PATTERN);

    return { status, foldedBy, foldMap: SpecHubMetadata.#foldMap(lines) };
  }

  /**
   * @param {string} text - the hub's text.
   * @returns {(string|null)} the trimmed text of the first H1 outside fenced
   *   code blocks, or `null`.
   */
  static title(text) {
    for (const line of SpecHubMetadata.unfencedLines(text)) {
      const match = H1_PATTERN.exec(line);

      if (match) {
        return match[1].trim();
      }
    }

    return null;
  }

  /**
   * @param {(string|null)} foldedBy - the raw `Folded by` value.
   * @returns {(string|null)} the issue number when the value is exactly a
   *   bare `#N`, otherwise `null`.
   */
  static foldIssueNumber(foldedBy) {
    return FOLD_ISSUE_PATTERN.exec(foldedBy ?? '')?.[1] ?? null;
  }

  /**
   * The link targets under the hub's `## Parts` heading, up to the next
   * H1 or H2. Fenced code blocks are ignored.
   * @param {string} content - the hub's content.
   * @returns {string[]} the raw link targets, in hub order.
   */
  static partTargets(content) {
    const targets = [];
    let inParts = false;

    for (const line of SpecHubMetadata.unfencedLines(content)) {
      if (SECTION_HEADING_PATTERN.test(line)) {
        inParts = PARTS_HEADING_PATTERN.test(line);
      } else if (inParts) {
        targets.push(...[...line.matchAll(INLINE_LINK_PATTERN)].map((link) => link[1].trim()));
      }
    }

    return targets;
  }

  /**
   * The body of the first `##` section whose heading starts with
   * `headingPrefix`, up to the next `#`/`##` heading. Fenced code blocks
   * are kept in the body, but headings inside them do not end it.
   * @param {string} text - the hub's text.
   * @param {string} headingPrefix - what the heading text starts with
   *   (without the `## `).
   * @returns {(string|null)} the trimmed section body, or `null`.
   */
  static sectionBody(text, headingPrefix) {
    const body = [];
    let fence = null;
    let inside = false;

    for (const line of SpecHubMetadata.#lines(text)) {
      const run = FENCE_PATTERN.exec(line)?.[1];

      if (fence) {
        fence = run && run.startsWith(fence) && line.trim() === run ? null : fence;
      } else if (run) {
        fence = run;
      } else if (SECTION_HEADING_PATTERN.test(line)) {
        if (inside) {
          break;
        }
        inside = line.startsWith(`## ${headingPrefix}`);
        continue;
      }

      if (inside) {
        body.push(line);
      }
    }

    return inside ? body.join('\n').trim() : null;
  }

  /**
   * @param {string} text - the text.
   * @returns {string[]} its lines, without carriage returns.
   */
  static #lines(text) {
    return String(text ?? '').split('\n').map((raw) => raw.replace(/\r$/, ''));
  }

  /**
   * Public so `SpecFoldMap` reads headings with the same fence rules.
   * @param {string} text - the text.
   * @returns {string[]} its lines outside fenced code blocks (fence lines
   *   included as empty strings so heading and table structure is kept).
   */
  static unfencedLines(text) {
    const result = [];
    let fence = null;

    for (const line of SpecHubMetadata.#lines(text)) {
      const run = FENCE_PATTERN.exec(line)?.[1];

      if (fence) {
        fence = run && run.startsWith(fence) && line.trim() === run ? null : fence;
        result.push('');
      } else if (run) {
        fence = run;
        result.push('');
      } else {
        result.push(line);
      }
    }

    return result;
  }

  /**
   * @param {string[]} lines - the unfenced lines.
   * @param {RegExp} pattern - the bullet pattern; group 1 is the value.
   * @returns {(string|null)} the first bullet's value, or `null`.
   */
  static #bullet(lines, pattern) {
    for (const line of lines) {
      const match = pattern.exec(line);

      if (match) {
        return match[1];
      }
    }

    return null;
  }

  /**
   * @param {string[]} lines - the unfenced lines.
   * @returns {Array<{unit: string, destination: string, drop: boolean}>}
   *   the data rows of the first table under `## Fold map`.
   */
  static #foldMap(lines) {
    const start = lines.findIndex((line) => FOLD_MAP_HEADING_PATTERN.test(line));

    if (start === -1) {
      return [];
    }

    const rows = [];
    let inTable = false;

    for (const line of lines.slice(start + 1)) {
      if (SECTION_HEADING_PATTERN.test(line)) {
        break;
      }

      const isRow = line.trim().startsWith('|');

      if (inTable && !isRow) {
        break;
      }
      inTable = inTable || isRow;

      if (isRow) {
        rows.push(line.trim());
      }
    }

    return rows
      .slice(1)
      .filter((row) => !SEPARATOR_PATTERN.test(row))
      .map((row) => SpecHubMetadata.#row(row))
      .filter((row) => row.unit !== '');
  }

  /**
   * @param {string} row - a table row line.
   * @returns {{unit: string, destination: string, drop: boolean}} the row.
   */
  static #row(row) {
    const cells = row.replace(/^\|/, '').replace(/\|$/, '').split('|');
    const unit = (cells[0] ?? '').trim();
    const destination = cells.slice(1).join('|').trim();

    return { unit, destination, drop: destination.startsWith('`drop`') };
  }
}

export default SpecHubMetadata;
