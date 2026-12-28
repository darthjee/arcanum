import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { REPO_ROOT, runCommand } from '../utils/runCommand.js';

// Shared setup of the arcanum/_lib engine_dispatch routing specs
// (spec/bin/sharedLibEngineDispatch/).

/**
 * The suite title every one of those specs starts with. Jasmine rejects
 * duplicate suite names, so each suite appends its own concern to it.
 */
export const ROUTING_SUITE = 'arcanum/_lib engine_dispatch routing (via the real shims)';

export const LIB_DIR = path.join(REPO_ROOT, 'arcanum', '_lib');

/**
 * Writes `content` to `file` under `repoPath`, creating its parents.
 * @param {string} repoPath - the fixture repo.
 * @param {string} file - the repo-relative path.
 * @param {string} content - the content.
 * @returns {Promise<void>} resolves once written.
 */
export async function seedFile(repoPath, file, content) {
  await mkdir(path.dirname(path.join(repoPath, file)), { recursive: true });
  await writeFile(path.join(repoPath, file), content);
}

/**
 * @param {{repoPath: string}} repo - the fixture repo.
 * @returns {Promise<void>} resolves once its `origin` remote is removed.
 */
export async function removeOrigin(repo) {
  await runCommand(['git', '-C', repo.repoPath, 'remote', 'remove', 'origin'], repo.repoPath);
}
