import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';

/**
 * Write `<skill>/SKILL.md` under `rootDir`.
 * @param {string} rootDir - the root directory.
 * @param {string} skill - the skill folder name.
 * @param {string} content - the file content.
 * @returns {Promise<void>} resolves once written.
 */
export async function writeSkill(rootDir, skill, content) {
  const dir = path.join(rootDir, skill);

  await mkdir(dir, { recursive: true });
  await writeFile(path.join(dir, 'SKILL.md'), content);
}

/**
 * Write `adapters/<harness>/proofs.json` under `rootDir`.
 * @param {string} rootDir - the root directory.
 * @param {string[]|string} content - the proof ids, or raw file content.
 * @param {string} [harness] - the adapter folder name.
 * @returns {Promise<void>} resolves once written.
 */
export async function writeProofs(rootDir, content, harness = 'pi') {
  const dir = path.join(rootDir, 'adapters', harness);

  await mkdir(dir, { recursive: true });
  await writeFile(path.join(dir, 'proofs.json'), typeof content === 'string' ? content : JSON.stringify(content));
}
