import { execFile } from 'node:child_process';
import { writeFile } from 'node:fs/promises';
import path from 'node:path';
import { promisify } from 'node:util';
import { REPO_ROOT } from '../utils/runCommand.js';
import { createTempDir, removeTempDir } from '../utils/tempDir.js';

// Harness of the arcanum/_lib/key_registry.sh specs
// (spec/bin/sharedLibKeyRegistry/).

const execFileAsync = promisify(execFile);
const KEY_REGISTRY_LIB = path.join(REPO_ROOT, 'arcanum', '_lib', 'key_registry.sh');
export const TIERS = ['local', 'repo', 'global'];

const ALLOWS_TIER_SCRIPT = [
  'source "$1"; shift',
  'while [ "$#" -gt 0 ]; do key_registry_allows_tier "$1" "$2"; echo "rc=$?"; shift 2; done'
].join('\n');

const DEFAULT_TIER_SCRIPT = [
  'source "$1"; shift',
  'for key in "$@"; do tier="$(key_registry_default_tier "$key")"; rc=$?; printf "%s|rc=%s\\n" "$tier" "$rc"; done'
].join('\n');

const HAS_KEY_SCRIPT = [
  'source "$1"; shift',
  'while [ "$#" -gt 0 ]; do key_registry_has_key "$1"; echo "$?"; shift; done'
].join('\n');

/**
 * @param {string|undefined} registryFile - the `KEY_REGISTRY_FILE` to
 *   use, or `undefined` to read the installed `keys.json`.
 * @returns {object} the env for the shell run.
 */
function shellEnv(registryFile) {
  const env = { ...process.env };

  delete env.KEY_REGISTRY_FILE;

  if (registryFile !== undefined) {
    env.KEY_REGISTRY_FILE = registryFile;
  }

  return env;
}

/**
 * Runs `key_registry_allows_tier` once per `[key, tier]` pair in a
 * single bash invocation.
 * @param {string|undefined} registryFile - see `shellEnv`.
 * @param {Array<[string, string]>} pairs - the lookups.
 * @returns {Promise<{results: string[], codes: string[], stderr: string}>}
 *   one printed result and one exit status per pair, plus stderr.
 */
export async function allowsTier(registryFile, pairs) {
  const { stdout, stderr } = await execFileAsync('bash', [
    '-c', ALLOWS_TIER_SCRIPT, 'key-registry-spec', KEY_REGISTRY_LIB, ...pairs.flat()
  ], { env: shellEnv(registryFile) });
  const lines = stdout.split('\n').filter((line) => line !== '');

  return {
    results: lines.filter((line) => !line.startsWith('rc=')),
    codes: lines.filter((line) => line.startsWith('rc=')).map((line) => line.slice(3)),
    stderr
  };
}

/**
 * Runs `key_registry_has_key` once per key in a single bash invocation.
 * @param {string|undefined} registryFile - see `shellEnv`.
 * @param {string[]} keys - the keys to check.
 * @returns {Promise<{codes: string[], stderr: string}>} one exit status
 *   per key, plus stderr.
 */
export async function hasKey(registryFile, keys) {
  const { stdout, stderr } = await execFileAsync('bash', [
    '-c', HAS_KEY_SCRIPT, 'key-registry-spec', KEY_REGISTRY_LIB, ...keys
  ], { env: shellEnv(registryFile) });

  return { codes: stdout.split('\n').filter((line) => line !== ''), stderr };
}

/**
 * Runs `key_registry_default_tier` once per key in a single bash
 * invocation.
 * @param {string|undefined} registryFile - see `shellEnv`.
 * @param {string[]} keys - the keys to look up.
 * @returns {Promise<{results: string[], codes: string[], stderr: string}>}
 *   one printed tier (`''` when nothing was printed) and one exit status
 *   per key, plus stderr.
 */
export async function defaultTier(registryFile, keys) {
  const { stdout, stderr } = await execFileAsync('bash', [
    '-c', DEFAULT_TIER_SCRIPT, 'key-registry-spec', KEY_REGISTRY_LIB, ...keys
  ], { env: shellEnv(registryFile) });
  const lines = stdout.split('\n').filter((line) => line !== '');

  return {
    results: lines.map((line) => line.replace(/\|rc=\d+$/, '')),
    codes: lines.map((line) => line.replace(/^.*\|rc=/, '')),
    stderr
  };
}

/**
 * Asserts each key printed its expected default tier, exited 0 and
 * wrote nothing to stderr.
 * @param {string|undefined} registryFile - see `shellEnv`.
 * @param {Array<[string, string]>} cases - `[key, expected]`.
 * @returns {Promise<void>} resolves once asserted.
 */
export async function expectDefaultTier(registryFile, cases) {
  const { results, codes, stderr } = await defaultTier(registryFile, cases.map(([key]) => key));

  expect(results).toEqual(cases.map(([, expected]) => expected));
  expect(codes).toEqual(cases.map(() => '0'));
  expect(stderr).toEqual('');
}

/**
 * Asserts each pair printed its expected result, exited 0 and wrote
 * nothing to stderr.
 * @param {string|undefined} registryFile - see `shellEnv`.
 * @param {Array<[string, string, string]>} cases - `[key, tier, expected]`.
 * @returns {Promise<void>} resolves once asserted.
 */
export async function expectAllowsTier(registryFile, cases) {
  const { results, codes, stderr } = await allowsTier(
    registryFile, cases.map(([key, tier]) => [key, tier])
  );

  expect(results).toEqual(cases.map(([, , expected]) => expected));
  expect(codes).toEqual(cases.map(() => '0'));
  expect(stderr).toEqual('');
}

/**
 * Declares a top-level `arcanum/_lib/key_registry.sh <concern>` suite,
 * with a per-spec temp dir for fixture registries. Jasmine rejects
 * duplicate suite names, so the concern is part of the title instead of a
 * nested `describe` under a title repeated across files.
 * @param {string} concern - the rest of the suite title.
 * @param {function(object): void} body - declares the specs; receives
 *   `{ files, writeRegistry, writeKeys }`, where `files.tempDir` and
 *   `files.registryFile` are refilled before each spec.
 */
export function describeKeyRegistry(concern, body) {
  describe(`arcanum/_lib/key_registry.sh ${concern}`, () => {
    const files = {};

    /**
     * @param {string} content - the raw registry file content.
     * @returns {Promise<void>} resolves once written.
     */
    const writeRegistry = (content) => writeFile(files.registryFile, content);

    /**
     * @param {Array<{key: string, tiers: string[]}>} keys - the entries.
     * @returns {Promise<void>} resolves once written.
     */
    const writeKeys = (keys) => writeRegistry(JSON.stringify({ format_version: 1, keys }));

    beforeEach(async () => {
      files.tempDir = await createTempDir('arcanum-core-key-registry-');
      files.registryFile = path.join(files.tempDir, 'keys.json');
    });

    afterEach(async () => {
      await removeTempDir(files.tempDir);
    });

    body({ files, writeRegistry, writeKeys });
  });
}
