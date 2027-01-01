import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { CAPABILITIES } from '../../../lib/utils/adapter/CapabilityVocabulary.js';

/**
 * Build a valid version-1 adapter manifest.
 * @param {object} [overrides] - top-level fields to replace.
 * @returns {object} the manifest.
 */
export function buildAdapterManifest(overrides = {}) {
  const capabilities = Object.fromEntries(CAPABILITIES.map((id) => [
    id,
    { status: 'native', mechanism: 'host primitive', proof: `pi.${id}` }
  ]));

  return {
    schemaVersion: 1,
    harness: 'pi',
    adapterVersion: '0.1.0',
    harnessVersion: { min: '1.11.0', exactForConformance: '1.11.0' },
    discovery: { skillRoot: '../..', canonicalSource: '../..' },
    capabilities,
    ...overrides
  };
}

/**
 * Write `adapters/<harness>/adapter.json` under `rootDir`.
 * @param {string} rootDir - the root directory.
 * @param {object|string} content - the manifest, or raw file content.
 * @param {string} [harness] - the adapter folder name.
 * @returns {Promise<string>} the written file's path.
 */
export async function writeAdapterManifest(rootDir, content, harness = 'pi') {
  const dir = path.join(rootDir, 'adapters', harness);
  const manifestPath = path.join(dir, 'adapter.json');

  await mkdir(dir, { recursive: true });
  await writeFile(manifestPath, typeof content === 'string' ? content : JSON.stringify(content));

  return manifestPath;
}
