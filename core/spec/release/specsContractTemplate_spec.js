import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { REPO_ROOT } from '../support/utils/runCommand.js';

// Repo-invariant spec for the specs contract (issue #957): guards that
// `init-claude/templates/specs.md` stays a byte copy of the contract
// prefix of `docs/agents/specs.md` (everything up to and including the
// `| --- | --- | --- |` separator row that follows `## Active specs`),
// that the template carries an empty index (nothing after its prefix),
// and that the `## Pipeline specs` section sits before `## Active specs`
// with its `### Hub fields`, `### Fold map`, `### Lifecycle` and
// `### Status` subsections in order. All heading matching is
// line-anchored and exact.
//
// Before the sync comparison, every fold provenance footer line of
// `docs/agents/specs.md` (exactly `> Folded from spec `<path>` by #<n>.`,
// see docs/agents/architecture/spec-pipeline.md#provenance-footer) is
// dropped from its contract prefix together with the single blank line
// directly after it: footers are repo-local provenance and never ship in
// the template. Lines of any other shape are compared as-is.

const REPO_SPECS = path.join(REPO_ROOT, 'docs/agents/specs.md');
const TEMPLATE = path.join(REPO_ROOT, 'init-claude/templates/specs.md');
const ACTIVE_SPECS = '## Active specs';
const PIPELINE_SPECS = '## Pipeline specs';
const SEPARATOR_ROW = '| --- | --- | --- |';
const PROVENANCE_FOOTER = /^> Folded from spec `[^`]+` by #\d+\.$/;
const PIPELINE_SUBSECTIONS = [
  '### Hub fields',
  '### Fold map',
  '### Lifecycle',
  '### Status'
];

/**
 * @param {string} text - the file content.
 * @returns {string[]} the lines of the text, without their newlines.
 */
function linesOf(text) {
  return text.split('\n');
}

/**
 * @param {string} text - the file content.
 * @param {string} heading - the exact heading line to look for.
 * @returns {number[]} the zero-based indexes of every line equal to `heading`.
 */
function headingIndexes(text, heading) {
  return linesOf(text).reduce((indexes, line, index) => {
    if (line === heading) {
      indexes.push(index);
    }
    return indexes;
  }, []);
}

/**
 * @param {string} text - the file content.
 * @returns {string} the content up to and including the newline ending the
 *   first separator row that follows the `## Active specs` line.
 * @throws {Error} when `## Active specs` or its separator row is missing.
 */
function contractPrefix(text) {
  const lines = linesOf(text);
  const activeIndex = lines.indexOf(ACTIVE_SPECS);
  if (activeIndex === -1) {
    throw new Error(`contract prefix: no "${ACTIVE_SPECS}" line found`);
  }
  const separatorIndex = lines.indexOf(SEPARATOR_ROW, activeIndex + 1);
  if (separatorIndex === -1 || separatorIndex === lines.length - 1) {
    throw new Error(
      `contract prefix: no newline-terminated "${SEPARATOR_ROW}" line after "${ACTIVE_SPECS}"`
    );
  }
  return `${lines.slice(0, separatorIndex + 1).join('\n')}\n`;
}

/**
 * @param {string} text - the content to clean.
 * @returns {string} the content without its provenance-footer lines, each
 *   dropped together with the single blank line directly after it.
 */
function stripProvenanceFooters(text) {
  const lines = linesOf(text);
  const kept = [];
  for (let index = 0; index < lines.length; index += 1) {
    if (PROVENANCE_FOOTER.test(lines[index])) {
      if (lines[index + 1] === '' && index + 1 < lines.length - 1) {
        index += 1;
      }
    } else {
      kept.push(lines[index]);
    }
  }
  return kept.join('\n');
}

/**
 * @param {string} left - the first text.
 * @param {string} right - the second text.
 * @returns {string} a description of the first differing line, or an empty
 *   string when both texts are equal.
 */
function firstDifference(left, right) {
  if (left === right) {
    return '';
  }
  const leftLines = linesOf(left);
  const rightLines = linesOf(right);
  const length = Math.max(leftLines.length, rightLines.length);
  for (let index = 0; index < length; index += 1) {
    if (leftLines[index] !== rightLines[index]) {
      return [
        `first difference at line ${index + 1}:`,
        `  docs/agents/specs.md:          ${JSON.stringify(leftLines[index])}`,
        `  init-claude/templates/specs.md: ${JSON.stringify(rightLines[index])}`
      ].join('\n');
    }
  }
  return 'texts differ only in line endings';
}

/**
 * Asserts the `## Pipeline specs` heading structure of a specs file.
 * @param {string} label - the file name used in failure messages.
 * @param {string} text - the file content.
 * @returns {void}
 */
function expectPipelineStructure(label, text) {
  const pipeline = headingIndexes(text, PIPELINE_SPECS);
  const active = headingIndexes(text, ACTIVE_SPECS);

  expect(pipeline.length).withContext(`${label}: "${PIPELINE_SPECS}" count`).toBe(1);
  expect(active.length).withContext(`${label}: "${ACTIVE_SPECS}" count`).toBe(1);
  expect(pipeline[0]).withContext(`${label}: "${PIPELINE_SPECS}" before "${ACTIVE_SPECS}"`)
    .toBeLessThan(active[0]);

  let previous = pipeline[0];
  PIPELINE_SUBSECTIONS.forEach((heading) => {
    const inSection = headingIndexes(text, heading)
      .filter((index) => index > pipeline[0] && index < active[0]);

    expect(inSection.length).withContext(`${label}: "${heading}" count in pipeline section`)
      .toBe(1);
    expect(inSection[0]).withContext(`${label}: "${heading}" order`).toBeGreaterThan(previous);
    previous = inSection[0];
  });
}

describe('specs contract template', () => {
  let repoSpecs;
  let template;

  beforeAll(async () => {
    repoSpecs = await readFile(REPO_SPECS, 'utf8');
    template = await readFile(TEMPLATE, 'utf8');
  });

  describe('contractPrefix', () => {
    it('cuts at the first separator row after the Active specs line', () => {
      const text = `# T\n\n${SEPARATOR_ROW}\n\n${ACTIVE_SPECS}\n\n| A | B | C |\n${SEPARATOR_ROW}\n| x | y | z |\n`;

      expect(contractPrefix(text))
        .toBe(`# T\n\n${SEPARATOR_ROW}\n\n${ACTIVE_SPECS}\n\n| A | B | C |\n${SEPARATOR_ROW}\n`);
    });

    it('fails when the Active specs line is missing', () => {
      expect(() => contractPrefix(`# T\n${SEPARATOR_ROW}\n`)).toThrowError(/Active specs/);
    });

    it('fails when the separator row is missing', () => {
      expect(() => contractPrefix(`${ACTIVE_SPECS}\n\n| A | B | C |\n`))
        .toThrowError(/separator|---/);
    });
  });

  describe('stripProvenanceFooters', () => {
    it('drops each footer line with the single blank line after it, keeping other lines', () => {
      const footer = '> Folded from spec `docs/agents/specs/x/specs.md` by #946.';
      const lookalike = '> Folded from spec docs/agents/specs/x/specs.md by #946.';
      const text = `# T\n\n- a\n\n${footer}\n\n\n${lookalike}\n\n### Next\n`;

      expect(stripProvenanceFooters(text))
        .toBe(`# T\n\n- a\n\n\n${lookalike}\n\n### Next\n`);
    });
  });

  it('keeps the template in sync with the contract prefix of docs/agents/specs.md', () => {
    const repoPrefix = stripProvenanceFooters(contractPrefix(repoSpecs));
    const templatePrefix = contractPrefix(template);

    expect(repoPrefix === templatePrefix)
      .withContext(firstDifference(repoPrefix, templatePrefix))
      .toBeTrue();
  });

  it('ships the template with an empty specs index', () => {
    expect(template === contractPrefix(template))
      .withContext('init-claude/templates/specs.md must end right after its separator row')
      .toBeTrue();
  });

  it('places the pipeline specs section and its subsections before Active specs', () => {
    expectPipelineStructure('init-claude/templates/specs.md', template);
    expectPipelineStructure('docs/agents/specs.md', repoSpecs);
  });
});
