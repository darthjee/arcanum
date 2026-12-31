import SpecHubMetadata from './SpecHubMetadata.js';

/** A `##` heading line; the first group is its text. */
const SECTION_PATTERN = /^## +(.+?)[ \t]*$/;

/** Headings the fold map never covers. */
const UNMAPPED_HEADINGS = new Set(['Parts', 'Fold map']);

/** A backticked part name on its own: `` `part.md` ``. */
const PART_LABEL_PATTERN = /^`([^`]+)`$/;

/** A part mapped by section: `` `part.md`: Section, Section ``. */
const PART_SECTIONS_LABEL_PATTERN = /^`([^`]+)` *: *(.+)$/;

/** Hub sections: `hub: Section, Section`. */
const HUB_LABEL_PATTERN = /^hub *: *(.+)$/;

/** A parenthesised note. */
const NOTE_PATTERN = /\([^)]*\)/g;

/** A backticked path. */
const BACKTICKED_PATTERN = /`([^`]+)`/g;

/** The only tree a fold destination may live in. */
const DESTINATION_ROOT = 'docs/agents/';

/** The tree the fold removes, never a destination. */
const SPECS_ROOT = 'docs/agents/specs/';

/**
 * Pure units of the spec hub's `## Fold map`, as `docs/agents/specs.md`
 * defines it: the sections a hub or a part has, the row labels, the
 * entries no row covers and the destination paths. It never reads a file.
 */
class SpecFoldMap {
  /**
   * @param {string} text - the hub's text.
   * @returns {string[]} the hub's `##` headings (fenced code ignored),
   *   except `## Parts` and `## Fold map`.
   */
  static hubSections(text) {
    return SpecFoldMap.partSections(text).filter((heading) => !UNMAPPED_HEADINGS.has(heading));
  }

  /**
   * @param {string} text - a part's text.
   * @returns {string[]} its `##` headings, fenced code ignored.
   */
  static partSections(text) {
    return SpecHubMetadata.unfencedLines(text)
      .map((line) => SECTION_PATTERN.exec(line)?.[1])
      .filter((heading) => heading !== undefined);
  }

  /**
   * @param {string} unit - a fold map row label.
   * @returns {({kind: 'part', part: string}
   *   |{kind: 'part-sections', part: string, sections: string[]}
   *   |{kind: 'hub', sections: string[]}
   *   |{kind: 'invalid'})} what the label names.
   */
  static parseLabel(unit) {
    const label = String(unit ?? '').trim();
    const whole = PART_LABEL_PATTERN.exec(label);

    if (whole) {
      return { kind: 'part', part: whole[1] };
    }

    const partial = PART_SECTIONS_LABEL_PATTERN.exec(label);

    if (partial && SpecFoldMap.#sectionList(partial[2]).length > 0) {
      return { kind: 'part-sections', part: partial[1], sections: SpecFoldMap.#sectionList(partial[2]) };
    }

    const hub = HUB_LABEL_PATTERN.exec(label);

    if (hub && SpecFoldMap.#sectionList(hub[1]).length > 0) {
      return { kind: 'hub', sections: SpecFoldMap.#sectionList(hub[1]) };
    }

    return { kind: 'invalid' };
  }

  /**
   * The entries no fold map row covers, in hub order: listed parts, then
   * hub sections, then the sections of parts mapped by section. A `drop`
   * row still counts as mapped. A row's section list is read against the
   * known headings, so a heading containing commas can be named.
   * @param {object} spec - the spec.
   * @param {string} spec.hubText - the hub's text.
   * @param {Array<{name: string, text: (string|null)}>} spec.parts - the
   *   listed parts, by their link target, with their text when readable.
   * @param {Array<{unit: string}>} spec.foldMap - the parsed fold map rows.
   * @returns {string[]} one description per unmapped entry.
   */
  static gaps({ hubText, parts, foldMap }) {
    const labels = foldMap.map((row) => SpecFoldMap.parseLabel(row.unit));
    const hubRows = labels.filter((label) => label.kind === 'hub');
    const gaps = [];

    for (const { name } of parts) {
      if (!labels.some((label) => label.part === name)) {
        gaps.push(`part ${name} has no fold map row`);
      }
    }

    for (const section of SpecFoldMap.#uncovered(SpecFoldMap.hubSections(hubText), hubRows)) {
      gaps.push(`hub section "${section}" has no fold map row`);
    }

    for (const { name, text } of parts) {
      gaps.push(...SpecFoldMap.#partGaps(name, text, labels));
    }

    return gaps;
  }

  /**
   * @param {string} destination - a fold map destination cell.
   * @returns {string[]} the backticked paths of a non-`drop` cell, with any
   *   parenthesised note and `#fragment` stripped.
   */
  static destinationPaths(destination) {
    const cell = String(destination ?? '').trim();

    if (cell.startsWith('`drop`')) {
      return [];
    }

    return [...cell.replace(NOTE_PATTERN, '').matchAll(BACKTICKED_PATTERN)]
      .map((match) => match[1].trim().replace(/#.*$/, ''));
  }

  /**
   * @param {string} destination - a destination path.
   * @returns {(string|null)} `null` when the path is allowed, otherwise why
   *   it is refused.
   */
  static destinationProblem(destination) {
    if (destination.startsWith('/')) {
      return 'it is an absolute path';
    }

    if (destination.split('/').includes('..')) {
      return 'it has a ".." segment';
    }

    if (!destination.startsWith(DESTINATION_ROOT)) {
      return `it is not under ${DESTINATION_ROOT}`;
    }

    if (destination.startsWith(SPECS_ROOT)) {
      return `it is inside ${SPECS_ROOT}, which the fold removes`;
    }

    return null;
  }

  /**
   * @param {string} part - the part's link target.
   * @param {(string|null)} text - the part's text, when readable.
   * @param {Array<object>} labels - the parsed row labels.
   * @returns {string[]} the sections of a part mapped by section that no
   *   row covers.
   */
  static #partGaps(part, text, labels) {
    const rows = labels.filter((label) => label.kind === 'part-sections' && label.part === part);

    if (rows.length === 0 || text === null || text === undefined) {
      return [];
    }

    return SpecFoldMap.#uncovered(SpecFoldMap.partSections(text), rows)
      .map((section) => `section "${section}" of part ${part} has no fold map row`);
  }

  /**
   * @param {string[]} headings - the known headings of one file.
   * @param {Array<{sections: string[]}>} rows - the parsed rows naming
   *   sections of that file.
   * @returns {string[]} the headings no row names, in file order.
   */
  static #uncovered(headings, rows) {
    const known = new Set(headings.map((heading) => SpecFoldMap.#sectionKey(heading)));
    const mapped = new Set(rows.flatMap((row) => SpecFoldMap.#namedSections(row.sections, known)));

    return headings.filter((heading) => !mapped.has(SpecFoldMap.#sectionKey(heading)));
  }

  /**
   * Reads one row's list left to right, taking at each position the longest
   * run of segments that is a known heading, else the single segment.
   * @param {string[]} segments - the row's comma-separated segments.
   * @param {Set<string>} known - the keys of the known headings.
   * @returns {string[]} the keys of the sections the row names.
   */
  static #namedSections(segments, known) {
    const names = [];
    let start = 0;

    while (start < segments.length) {
      let end = segments.length;

      while (end > start + 1 && !known.has(segments.slice(start, end).join(', '))) {
        end -= 1;
      }

      names.push(segments.slice(start, end).join(', '));
      start = end;
    }

    return names;
  }

  /**
   * @param {string} heading - a `##` heading's text.
   * @returns {string} the form headings and row lists are compared in.
   */
  static #sectionKey(heading) {
    return SpecFoldMap.#sectionList(heading).join(', ');
  }

  /**
   * @param {string} list - a comma-separated list of section names.
   * @returns {string[]} the trimmed, non-empty names.
   */
  static #sectionList(list) {
    return list.split(',').map((name) => name.trim()).filter((name) => name !== '');
  }
}

export default SpecFoldMap;
