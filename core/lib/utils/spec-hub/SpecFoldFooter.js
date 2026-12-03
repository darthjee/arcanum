import { lstat, readFile, readdir } from 'node:fs/promises';
import path from 'node:path';

/** The docs folders walked from the repo root down to the search root. */
const SEARCH_ROOT = ['docs', 'agents'];

/** The fold issue number of a footer line. */
const ISSUE_PATTERN = /^\d+$/;

/**
 * Builds and finds the fold provenance footer, as
 * `docs/agents/specs/spec-first-split-flow/fold.md#provenance-footer`
 * defines it: ``> Folded from spec `<hub path>` by #<N>.``. Shared by the
 * spec resolver and the post-fold verification so the two cannot drift.
 */
class SpecFoldFooter {
  /**
   * Build the exact footer line.
   * @param {string} hubPath - the repo-relative hub path.
   * @param {(number|string)} issue - the fold issue number.
   * @returns {string} the footer line.
   */
  static line(hubPath, issue) {
    return `${SpecFoldFooter.#prefix(hubPath)}${issue}.`;
  }

  /**
   * Find every footer for `hubPath` in `docs/agents/**\/*.md` on the working
   * tree. Symlinked files and directories are never followed.
   * @param {string} repoPath - the repo root.
   * @param {string} hubPath - the repo-relative hub path.
   * @returns {Promise<Array<{file: string, issue: number}>>} every match,
   *   with `file` relative to `repoPath`, sorted by file and then line.
   */
  static async find(repoPath, hubPath) {
    if (!await SpecFoldFooter.#hasSearchRoot(repoPath)) {
      return [];
    }

    const files = await SpecFoldFooter.#markdownFiles(repoPath, SEARCH_ROOT.join('/'));
    const matches = [];

    for (const file of files.sort()) {
      const content = await readFile(path.join(repoPath, file), 'utf8');

      matches.push(...SpecFoldFooter.#matches(content, hubPath).map((issue) => ({ file, issue })));
    }

    return matches;
  }

  /**
   * The footer text that precedes the issue number.
   * @param {string} hubPath - the repo-relative hub path.
   * @returns {string} the prefix.
   */
  static #prefix(hubPath) {
    return `> Folded from spec \`${hubPath}\` by #`;
  }

  /**
   * The fold issue numbers of every footer line of `content`.
   * @param {string} content - a document's content.
   * @param {string} hubPath - the repo-relative hub path.
   * @returns {number[]} the issue numbers, in line order.
   */
  static #matches(content, hubPath) {
    const prefix = SpecFoldFooter.#prefix(hubPath);

    return content
      .split('\n')
      .map((line) => line.trimEnd())
      .filter((line) => line.startsWith(prefix) && line.endsWith('.'))
      .map((line) => line.slice(prefix.length, -1))
      .filter((issue) => ISSUE_PATTERN.test(issue))
      .map(Number);
  }

  /**
   * Whether `docs/agents` exists as real (non-symlink) directories.
   * @param {string} repoPath - the repo root.
   * @returns {Promise<boolean>} true when it can be walked.
   */
  static async #hasSearchRoot(repoPath) {
    let current = repoPath;

    for (const segment of SEARCH_ROOT) {
      current = path.join(current, segment);

      try {
        if (!(await lstat(current)).isDirectory()) {
          return false;
        }
      } catch (error) {
        if (error.code === 'ENOENT' || error.code === 'ENOTDIR') {
          return false;
        }
        throw error;
      }
    }

    return true;
  }

  /**
   * Every regular `.md` file under `dir`, skipping symlinks (directory
   * entries report the link itself, never its target).
   * @param {string} repoPath - the repo root.
   * @param {string} dir - the repo-relative directory to walk.
   * @returns {Promise<string[]>} the repo-relative file paths.
   */
  static async #markdownFiles(repoPath, dir) {
    const entries = await readdir(path.join(repoPath, dir), { withFileTypes: true });
    const files = [];

    for (const entry of entries) {
      const relative = `${dir}/${entry.name}`;

      if (entry.isDirectory()) {
        files.push(...await SpecFoldFooter.#markdownFiles(repoPath, relative));
      } else if (entry.isFile() && entry.name.endsWith('.md')) {
        files.push(relative);
      }
    }

    return files;
  }
}

export default SpecFoldFooter;
