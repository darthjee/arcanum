import { readFile, stat } from 'node:fs/promises';
import path from 'node:path';
import { NATIVE_BIN, REPO_ROOT, runCommand } from '../support/utils/runCommand.js';
import { createTempDir, removeTempDir } from '../support/utils/tempDir.js';

// Contract spec for the per-repo instructions migrations that own the
// Specs concern of docs/agents/arcanum-split-issue.md: 2.5.0/003 adds it
// (issue #935) and the pending one rewords it (issue #959). The paths are
// full string literals so `scripts/bump-version.sh` can rewrite them on
// release. NOT a parity spec. The drift guard asserts the new bullet
// quoted by the rewording instructions matches what the native seed
// writes, and the replaced one is exactly what 2.5.0 shipped.

const INSTRUCTIONS = path.join(REPO_ROOT, 'arcanum/migrations/repos/2.5.0/003.instructions.md');
const DESCRIPTION = path.join(REPO_ROOT, 'arcanum/migrations/repos/2.5.0/003.md');
const MANIFEST = path.join(path.dirname(INSTRUCTIONS), 'migrations.json');
const REWORD_INSTRUCTIONS = path.join(REPO_ROOT, 'arcanum/migrations/repos/2.6.0/001.instructions.md');
const REWORD_DESCRIPTION = path.join(REPO_ROOT, 'arcanum/migrations/repos/2.6.0/001.md');
const REWORD_MANIFEST = path.join(path.dirname(REWORD_INSTRUCTIONS), 'migrations.json');
const BULLET_PREFIX = '- **Specs** —';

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
 * @param {string} filePath - an instructions file.
 * @returns {Promise<string[]>} the Specs bullet lines it quotes, in
 *   order, without their list indentation.
 */
async function quotedBullets(filePath) {
  const contents = await readFile(filePath, 'utf8');

  return contents.split('\n').map((line) => line.trimStart()).filter((line) => line.startsWith(BULLET_PREFIX));
}

describe('split checklist specs-concern migrations', () => {
  [
    { id: '003', manifest: MANIFEST, description: DESCRIPTION, instructions: INSTRUCTIONS },
    { id: '001', manifest: REWORD_MANIFEST, description: REWORD_DESCRIPTION, instructions: REWORD_INSTRUCTIONS }
  ].forEach(({ id, manifest, description, instructions }) => {
    const name = path.relative(REPO_ROOT, instructions);

    it(`declares a skippable repo-scoped instructions entry for ${name}`, async () => {
      const entries = JSON.parse(await readFile(manifest, 'utf8'));

      expect(entries.find((item) => item.id === id)).toEqual({
        id,
        type: 'instructions',
        description_file: `${id}.md`,
        instructions_file: `${id}.instructions.md`,
        skippable: true,
        applies_to: 'repo'
      });
    });

    it(`ships both the description and the instructions files of ${name}`, async () => {
      expect(await exists(description)).toBeTrue();
      expect(await exists(instructions)).toBeTrue();
    });
  });

  describe('drift guard', () => {
    let repoPath;

    beforeEach(async () => {
      repoPath = await createTempDir('arcanum-core-split-checklist-specs-');
    });

    afterEach(async () => {
      await removeTempDir(repoPath);
    });

    it('replaces the exact Specs bullet 2.5.0 shipped', async () => {
      const shipped = await quotedBullets(INSTRUCTIONS);
      const reworded = await quotedBullets(REWORD_INSTRUCTIONS);

      expect(shipped.length).toEqual(1);
      expect(reworded.length).toEqual(2);
      expect(reworded[0]).toEqual(shipped[0]);
    });

    it('quotes the exact Specs bullet the native seed writes', async () => {
      const bullet = (await quotedBullets(REWORD_INSTRUCTIONS)).at(-1);

      const result = await runCommand(
        [process.execPath, NATIVE_BIN, 'init-claude-setup-docs-structure', repoPath],
        repoPath,
        process.env
      );

      expect(result.code).toEqual(0);

      const seeded = await readFile(path.join(repoPath, 'docs/agents/arcanum-split-issue.md'), 'utf8');

      expect(seeded.split('\n')).toContain(bullet);
    });
  });
});
