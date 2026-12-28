import { mkdir, symlink, writeFile } from 'node:fs/promises';
import path from 'node:path';
import SpecResolver from '../../../lib/utils/spec-hub/SpecResolver.js';
import { createTempDir, removeTempDir } from '../utils/tempDir.js';

export const FLAT_HUB = 'docs/agents/specs/flat.md';

/**
 * Build a hub document listing the given link targets under `## Parts`.
 * @param {...string} targets - the part link targets.
 * @returns {string} the hub content.
 */
export const hubWith = (...targets) => [
  '# Spec', '', 'See [outside](../elsewhere.md).', '', '## Parts', '',
  ...targets.map((target) => `- [part](${target})`),
  '', '## Fold map', '', '[also outside](../../x.md)', ''
].join('\n');

/**
 * Register the temp repo lifecycle of the `SpecResolver` specs; call it from
 * inside a `describe`.
 * @returns {object} `{ repoPath, resolver, write, link }` — `repoPath` and
 *   `resolver` are populated once `beforeEach` runs.
 */
export function specResolverWorld() {
  const world = { repoPath: undefined, resolver: undefined };

  /**
   * Write a file under the temp repo.
   * @param {string} file - the repo-relative path.
   * @param {string} [content] - the content.
   */
  world.write = async (file, content = '# doc\n') => {
    await mkdir(path.dirname(path.join(world.repoPath, file)), { recursive: true });
    await writeFile(path.join(world.repoPath, file), content);
  };

  /**
   * Symlink `link` to `target`, both relative to the temp repo.
   * @param {string} target - the existing path.
   * @param {string} link - the link to create.
   */
  world.link = async (target, link) => {
    await mkdir(path.dirname(path.join(world.repoPath, link)), { recursive: true });
    await symlink(path.join(world.repoPath, target), path.join(world.repoPath, link));
  };

  beforeEach(async () => {
    world.repoPath = await createTempDir('arcanum-core-spec-resolver-');
    world.resolver = new SpecResolver({ repoPath: world.repoPath });
  });

  afterEach(async () => {
    await removeTempDir(world.repoPath);
  });

  return world;
}
