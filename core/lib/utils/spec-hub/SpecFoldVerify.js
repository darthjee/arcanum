import { lstat, readFile } from 'node:fs/promises';
import path from 'node:path';
import SpecDialogueMenu from './SpecDialogueMenu.js';
import SpecFoldFooter from './SpecFoldFooter.js';
import SpecHubMetadata from './SpecHubMetadata.js';

/** The file name of a directory-layout hub. */
const DIRECTORY_HUB = 'specs.md';

/** The spec index, relative to the repo root. */
const INDEX_FILE = 'docs/agents/specs.md';

/** The folder the index's links are relative to. */
const INDEX_ROOT = 'docs/agents/';

/**
 * The post-fold verification of `spec_fold_check --verify`, as
 * `docs/agents/specs/spec-first-split-flow/fold.md#post-fold-verification`
 * defines it. Reads the working tree only: no network, no git, no writes.
 */
class SpecFoldVerify {
  /**
   * @param {object} options - the options.
   * @param {string} options.repoPath - the repo root.
   */
  constructor({ repoPath }) {
    this.repoPath = repoPath;
  }

  /**
   * Check the fold PR's working tree.
   * @param {string} hubPath - the repo-relative hub path.
   * @param {string} foldIssue - the fold issue number, without `#`.
   * @returns {Promise<Array<{check: string, detail: string}>>} the
   *   failures, in check order; empty when the fold is complete.
   */
  async check(hubPath, foldIssue) {
    const directory = path.posix.basename(hubPath) === DIRECTORY_HUB;
    const leftover = directory ? path.posix.dirname(hubPath) : hubPath;

    return [
      ...await this.#specFiles(leftover),
      ...await this.#indexRow(hubPath, directory ? `${leftover}/` : hubPath),
      ...await this.#footer(hubPath, foldIssue)
    ];
  }

  /**
   * @param {string} leftover - the topic directory or the single-file hub.
   * @returns {Promise<Array<{check: string, detail: string}>>} the
   *   spec-files failure, if any.
   */
  async #specFiles(leftover) {
    try {
      await lstat(path.join(this.repoPath, leftover));
    } catch (error) {
      if (error.code === 'ENOENT' || error.code === 'ENOTDIR') {
        return [];
      }
      throw error;
    }

    return [SpecFoldVerify.#fail('spec-files', leftover)];
  }

  /**
   * @param {string} hubPath - the repo-relative hub path.
   * @param {string} reference - the hub path, or the topic directory with
   *   a trailing `/`, an index row must not mention.
   * @returns {Promise<Array<{check: string, detail: string}>>} the
   *   index-row failures.
   */
  async #indexRow(hubPath, reference) {
    const needles = [hubPath, reference, reference.slice(INDEX_ROOT.length)];
    let text;

    try {
      text = await readFile(path.join(this.repoPath, INDEX_FILE), 'utf8');
    } catch (error) {
      if (error.code === 'ENOENT' || error.code === 'ENOTDIR') {
        return [];
      }
      throw error;
    }

    return SpecHubMetadata.unfencedLines(text)
      .map((line) => line.trim())
      .filter((line) => line.startsWith('|') && needles.some((needle) => line.includes(needle)))
      .map((line) => SpecFoldVerify.#fail('index-row', line));
  }

  /**
   * @param {string} hubPath - the repo-relative hub path.
   * @param {string} foldIssue - the fold issue number.
   * @returns {Promise<Array<{check: string, detail: string}>>} the
   *   footer failure, if any.
   */
  async #footer(hubPath, foldIssue) {
    const footers = await SpecFoldFooter.find(this.repoPath, hubPath);

    if (footers.some((footer) => footer.issue === Number(foldIssue))) {
      return [];
    }

    const others = [...new Set(footers.map((footer) => `#${footer.issue}`))];
    const detail = `no footer for ${hubPath} by #${foldIssue}`;

    return [SpecFoldVerify.#fail('footer', others.length > 0 ? `${detail}; found only ${others.join(', ')}` : detail)];
  }

  /**
   * @param {string} check - the check name.
   * @param {string} detail - what is wrong; made single-line and safe.
   * @returns {{check: string, detail: string}} the failure.
   */
  static #fail(check, detail) {
    return { check, detail: SpecDialogueMenu.clean(detail) };
  }
}

export default SpecFoldVerify;
