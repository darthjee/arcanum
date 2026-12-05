import { mkdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';

const FIXTURE_DIR = path.join(
  path.dirname(new URL(import.meta.url).pathname),
  '../fixtures/arcanum-split-issue/spec-driven'
);

/** The hub path the fixture installs, and the issue-body pointer line for it. */
export const SPEC_DRIVEN_HUB = 'docs/agents/specs/my-topic/specs.md';
export const SPEC_DRIVEN_POINTER = `**Spec hub:** [${SPEC_DRIVEN_HUB}](${SPEC_DRIVEN_HUB})`;

/** The fold-map units (non-`drop` rows) of the fixture hub, as `spec-coverage units` prints them. */
export const SPEC_DRIVEN_UNITS = Object.freeze(['`resolver.md`', '`guard.md`', '`ordering.md`: Edges, Order']);

/** The fixture hub's `drop` rows. */
export const SPEC_DRIVEN_DROPS = Object.freeze(['hub: Goal', '`acceptance.md`']);

/**
 * Copies the fixture hub and its two parts into a repo, under
 * `docs/agents/specs/my-topic/`.
 * @param {string} repoPath - the repo root.
 * @param {object} [options] - what the hub says.
 * @param {string} [options.status] - the hub's `Status` value.
 * @param {(string|null)} [options.foldedBy] - the hub's `Folded by` value;
 *   `null` leaves the line out.
 * @returns {Promise<void>} resolves once the files are written.
 */
export async function installSpecDrivenHub(repoPath, { status = 'Ready', foldedBy = '#77' } = {}) {
  const dir = path.join(repoPath, path.dirname(SPEC_DRIVEN_HUB));

  await mkdir(dir, { recursive: true });

  const hub = (await readFile(path.join(FIXTURE_DIR, 'specs.md'), 'utf8'))
    .replace('{{STATUS}}', status)
    .replace(foldedBy === null ? /- \*\*Folded by:\*\* \{\{FOLDED_BY\}\}\n/ : '{{FOLDED_BY}}', foldedBy ?? '');

  await writeFile(path.join(dir, 'specs.md'), hub);

  for (const part of ['resolver.md', 'guard.md']) {
    await writeFile(path.join(dir, part), await readFile(path.join(FIXTURE_DIR, part), 'utf8'));
  }
}
