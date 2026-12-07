import { readFile, stat } from 'node:fs/promises';
import path from 'node:path';
import { REPO_ROOT } from '../support/utils/runCommand.js';

// Contract spec for the pending instructions migration that adds the
// pipeline specs contract to an existing docs/agents/specs.md (issue #969).
// The path is one full string literal so `scripts/bump-version.sh` can
// rewrite it on release. NOT a parity spec. The drift guard asserts that
// every piece quoted by the instructions appears byte for byte in the
// init-claude specs.md template.

const INSTRUCTIONS = path.join(REPO_ROOT, 'arcanum/migrations/repos/2.6.0/004.instructions.md');
const DESCRIPTION = path.join(path.dirname(INSTRUCTIONS), '004.md');
const MANIFEST = path.join(path.dirname(INSTRUCTIONS), 'migrations.json');
const TEMPLATE = path.join(REPO_ROOT, 'init-claude/templates/specs.md');
const HEADINGS = [
  '## The Pipeline specs block',
  '## The directory-form bullet',
  '## The file-layout line',
  '## The hub sentence'
];

/**
 * @param {string} filePath - the path to check.
 * @returns {Promise<boolean>} whether the path exists.
 */
async function exists(filePath) {
  try {
    await stat(filePath);
    return true;
  } catch {
    return false;
  }
}

/**
 * Extracts the first fenced block that follows a heading. The opening
 * fence is a run of three or more backticks, optionally followed by
 * `markdown`; it closes on a line holding the same number of backticks.
 * @param {string} contents - the instructions file contents.
 * @param {string} heading - the exact heading line to look for.
 * @returns {string} the lines inside the fence, joined with newlines.
 */
function quotedPiece(contents, heading) {
  const lines = contents.split('\n');
  const headingIndex = lines.indexOf(heading);

  if (headingIndex === -1) {
    return '';
  }

  const opening = lines.findIndex((line, index) => index > headingIndex && /^`{3,}(markdown)?$/.test(line));

  if (opening === -1) {
    return '';
  }

  const fence = lines[opening].match(/^`+/)[0];
  const closing = lines.findIndex((line, index) => index > opening && line === fence);

  if (closing === -1) {
    return '';
  }

  return lines.slice(opening + 1, closing).join('\n');
}

describe('specs contract migration', () => {
  it('declares a skippable repo-scoped instructions entry 004', async () => {
    const entries = JSON.parse(await readFile(MANIFEST, 'utf8'));

    expect(entries.find((item) => item.id === '004')).toEqual({
      id: '004',
      type: 'instructions',
      description_file: '004.md',
      instructions_file: '004.instructions.md',
      skippable: true,
      applies_to: 'repo'
    });
  });

  it('ships both the description and the instructions files', async () => {
    expect(await exists(DESCRIPTION)).toBeTrue();
    expect(await exists(INSTRUCTIONS)).toBeTrue();
  });

  it('starts the description with the migration title', async () => {
    const description = await readFile(DESCRIPTION, 'utf8');

    expect(description.startsWith('# Migration 004 (next) — ')).toBeTrue();
  });

  describe('drift guard', () => {
    let instructions;
    let template;

    beforeAll(async () => {
      instructions = await readFile(INSTRUCTIONS, 'utf8');
      template = await readFile(TEMPLATE, 'utf8');
    });

    HEADINGS.forEach((heading) => {
      it(`quotes a non-empty piece under "${heading}" that the template contains`, () => {
        const piece = quotedPiece(instructions, heading);

        expect(piece).not.toEqual('');
        expect(template.includes(piece)).toBeTrue();
      });
    });

    it('quotes a Pipeline specs block that stops before Active specs', () => {
      const piece = quotedPiece(instructions, HEADINGS[0]);

      expect(piece.startsWith('## Pipeline specs')).toBeTrue();
      expect(piece).not.toContain('## Active specs');
    });

    it('has exactly one Pipeline specs heading in the template', () => {
      const headings = template.split('\n').filter((line) => line === '## Pipeline specs');

      expect(headings.length).toEqual(1);
    });
  });
});
