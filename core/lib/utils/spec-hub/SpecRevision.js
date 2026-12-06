import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import path from 'node:path';

/** The shape of a revision string. */
const REVISION_PATTERN = /^sha256:[0-9a-f]{64}$/;

/**
 * Computes the revision of a resolved spec: a sha256 content hash over the
 * hub and its parts, so a change to any file, to the part order or to a
 * part's path changes the revision.
 */
class SpecRevision {
  /** The shape of a revision string. */
  static PATTERN = REVISION_PATTERN;

  /**
   * Hash the files, in order. Each file feeds
   * `<path>\n<byte length>\n<content bytes>` into one digest.
   * @param {string} repoPath - the repo root the paths are relative to.
   * @param {string[]} files - the repo-relative paths, hub first then parts.
   * @returns {Promise<string>} the revision, `sha256:<64 lowercase hex>`.
   * @throws {Error} when a file cannot be read.
   */
  static async compute(repoPath, files) {
    const hash = createHash('sha256');

    for (const file of files) {
      const content = await readFile(path.join(repoPath, file));

      hash.update(`${file}\n${content.length}\n`);
      hash.update(content);
    }

    return `sha256:${hash.digest('hex')}`;
  }
}

export default SpecRevision;
