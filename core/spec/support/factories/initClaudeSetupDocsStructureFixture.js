import { readFile } from 'node:fs/promises';
import path from 'node:path';
import InitClaudeSetupDocsStructure from '../../../lib/commands/init-claude/InitClaudeSetupDocsStructure.js';
import RepoContext from '../../../lib/context/RepoContext.js';
import { resolveInstallPath } from '../../../lib/utils/file/InstallRoot.js';
import { createTempDir, removeTempDir } from '../utils/tempDir.js';

export const PATHS = [
  'docs/agents/issues/.gitkeep',
  'docs/agents/plans/.gitkeep',
  'docs/agents/architecture.md',
  'docs/agents/flow.md',
  'docs/agents/issue-enhancement.md',
  'docs/agents/arcanum-split-issue.md',
  'docs/agents/specs.md',
  'docs/agents/specs/.gitkeep'
];

export const SPECS_INDEX = 'docs/agents/specs.md';
export const SPECS_GITKEEP = 'docs/agents/specs/.gitkeep';

export const WARNING = 'Warning: AGENTS.md not found — skipping Documentation section append.\n';

export const SPECS_INDEX_NOTE =
  'Note: docs/agents/specs.md already exists and was left untouched; ' +
  'compare it with init-claude/templates/specs.md if it is outdated.\n';

export const SPECS_DIR_WARNING =
  'Warning: docs/agents/specs exists and is not a directory — skipping docs/agents/specs/.gitkeep.\n';

export const MISSING_SPECS_LINK_WARNING =
  'Warning: AGENTS.md has a ## Documentation section with no link to docs/agents/specs.md — ' +
  'add the Specs row and the ### Specs subsection from ' +
  'init-claude/templates/agents-documentation-section.md.\n';

/**
 * @param {string} name - a template file name.
 * @returns {Promise<string>} the install template's contents.
 */
export function template(name) {
  return readFile(resolveInstallPath('init-claude', 'templates', name), 'utf8');
}

/**
 * @param {string[]} paths - relative paths.
 * @returns {string} the indented listing lines.
 */
export function listing(paths) {
  return paths.map((file) => `  ${file}\n`).join('');
}

/**
 * Wires up the temp repo, fake stderr and command of the
 * `InitClaudeSetupDocsStructure` specs. Call it inside `describe`.
 * @returns {object} a mutable state object (`dir`, `stderr`, `command`),
 *   populated once `beforeEach` runs and replaceable by the specs, plus
 *   `repo` and `read`.
 */
export function initClaudeSetupDocsStructureFixture() {
  const state = {};

  /**
   * @param {string} relative - a path relative to the temp repo.
   * @returns {string} its absolute path.
   */
  state.repo = (relative) => path.join(state.dir, relative);

  /**
   * @param {string} relative - a path relative to the temp repo.
   * @returns {Promise<string>} its contents.
   */
  state.read = (relative) => readFile(state.repo(relative), 'utf8');

  beforeEach(async () => {
    state.dir = await createTempDir();
    state.stderr = { write: jasmine.createSpy('write') };
    state.command = new InitClaudeSetupDocsStructure(new RepoContext({ repoPath: state.dir }), { stderr: state.stderr });
  });

  afterEach(async () => {
    await removeTempDir(state.dir);
  });

  return state;
}
