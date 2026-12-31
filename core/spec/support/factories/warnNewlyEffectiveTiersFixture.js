import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { REPO_ROOT, runCommand } from '../utils/runCommand.js';
import { createTempDir, removeTempDir } from '../utils/tempDir.js';

// Shared setup of the contract specs for the two warn-only migrations of
// issue #907. The script paths are full string literals so
// `scripts/bump-version.sh` can rewrite them on release.

export const GLOBAL_SCRIPT = path.join(REPO_ROOT, 'arcanum/migrations/repos/2.4.0/002.sh');
export const LOCAL_SCRIPT = path.join(REPO_ROOT, 'arcanum/migrations/repos/2.4.0/003.sh');
export const LOCAL_CONFIG = '.claude/state/arcanum-config.json';
export const REPO_CONFIG = '.claude/configuration/arcanum-repo-config.json';

/**
 * @param {string} file - the absolute file path.
 * @param {string} content - the raw content.
 * @returns {Promise<void>} resolves once written.
 */
export async function writeRaw(file, content) {
  await mkdir(path.dirname(file), { recursive: true });
  await writeFile(file, content);
}

/**
 * Wires up the temp repo and global config dir of the warn-only migration
 * specs. Call it inside `describe`.
 * @returns {object} a mutable state object (`repoPath`, `configDir`,
 *   `globalFile`), populated once `beforeEach` runs, plus `runMigration`.
 */
export function warnNewlyEffectiveTiersFixture() {
  const state = {};

  /**
   * @param {string} script - the migration script.
   * @param {string} subcommand - the migration's subcommand.
   * @returns {Promise<{stdout: string, stderr: string, code: number}>} the result.
   */
  state.runMigration = (script, subcommand) => runCommand(
    ['bash', script, subcommand], state.repoPath, { ...process.env, CLAUDE_CONFIG_DIR: state.configDir }
  );

  beforeEach(async () => {
    state.repoPath = await createTempDir('arcanum-core-warn-tiers-repo-');
    state.configDir = await createTempDir('arcanum-core-warn-tiers-global-');
    state.globalFile = path.join(state.configDir, 'arcanum-config.json');
  });

  afterEach(async () => {
    await removeTempDir(state.repoPath);
    await removeTempDir(state.configDir);
  });

  return state;
}
