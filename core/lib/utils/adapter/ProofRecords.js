import { readFile } from 'node:fs/promises';
import path from 'node:path';

const isProofId = (value) => typeof value === 'string' && value.trim() !== '';

/**
 * Loads `<rootDir>/adapters/<harness>/proofs.json`, the JSON list of the
 * proof ids an adapter has proven.
 */
class ProofRecords {
  /**
   * @param {object} options - the loader's options.
   * @param {string} options.rootDir - the directory holding `adapters/`.
   */
  constructor({ rootDir }) {
    this.rootDir = rootDir;
  }

  /**
   * @param {string} harness - the adapter folder name, already validated
   *   (see `AdapterManifestValidator#load`).
   * @returns {Promise<Set<string>>} the proven ids; empty without a file.
   * @throws {Error} on an unreadable or malformed file.
   */
  async load(harness) {
    const file = path.join(this.rootDir, 'adapters', harness, 'proofs.json');
    const fail = (reason, cause) => {
      throw new Error(`Error: invalid proof records: ${file}: ${reason}`, { cause });
    };
    let raw;

    try {
      raw = await readFile(file, 'utf8');
    } catch (cause) {
      if (cause.code === 'ENOENT') {
        return new Set();
      }

      fail(`cannot read file (${cause.code})`, cause);
    }

    let ids;

    try {
      ids = JSON.parse(raw);
    } catch (cause) {
      fail(`invalid JSON (${cause.message})`, cause);
    }

    if (!Array.isArray(ids) || !ids.every(isProofId)) {
      fail('must be a list of proof id strings');
    }

    return new Set(ids);
  }
}

export default ProofRecords;
