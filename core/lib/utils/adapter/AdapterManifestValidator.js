import { readFile } from 'node:fs/promises';
import path from 'node:path';
import AdapterManifestError from '../errors/AdapterManifestError.js';
import { ADAPTER_MANIFEST_SCHEMA, HARNESS_NAME, SCHEMA_VERSION } from './AdapterManifestSchema.js';

const isObject = (value) => typeof value === 'object' && value !== null && !Array.isArray(value);

// Capability identifiers contain dots, so keys that do are bracketed.
const fieldName = (parent, key) => {
  if (key.includes('.')) {
    return `${parent}["${key}"]`;
  }

  return parent ? `${parent}.${key}` : key;
};

/**
 * Loads `<rootDir>/adapters/<harness>/adapter.json` and validates it
 * against the adapter manifest schema. It fails explicitly, so callers can
 * run it before any skill discovery.
 */
class AdapterManifestValidator {
  /**
   * @param {object} options - the validator's options.
   * @param {string} options.rootDir - the directory holding `adapters/`.
   */
  constructor({ rootDir }) {
    this.rootDir = rootDir;
  }

  /**
   * @param {string} harness - the adapter folder name.
   * @returns {Promise<object>} the parsed, valid manifest.
   * @throws {AdapterManifestError} on a bad harness name, or a missing,
   *   unreadable or invalid manifest.
   */
  async load(harness) {
    if (typeof harness !== 'string' || !HARNESS_NAME.test(harness)) {
      throw new AdapterManifestError({
        field: 'harness',
        reason: `invalid harness name ${JSON.stringify(harness)}`
      });
    }

    const manifestPath = path.join(this.rootDir, 'adapters', harness, 'adapter.json');
    const manifest = await this.#parse(manifestPath);
    const fail = (field, reason) => {
      throw new AdapterManifestError({ manifestPath, field: field || undefined, reason });
    };

    this.#checkSchemaVersion(manifest, fail);
    this.#check(manifest, ADAPTER_MANIFEST_SCHEMA, '', fail);

    if (manifest.harness !== harness) {
      fail('harness', `must equal the adapter folder name "${harness}"`);
    }

    return manifest;
  }

  async #parse(manifestPath) {
    let raw;

    try {
      raw = await readFile(manifestPath, 'utf8');
    } catch (cause) {
      const reason = cause.code === 'ENOENT' ? 'manifest not found' : `cannot read manifest (${cause.code})`;

      throw new AdapterManifestError({ manifestPath, reason, cause });
    }

    try {
      return JSON.parse(raw);
    } catch (cause) {
      throw new AdapterManifestError({ manifestPath, reason: `invalid JSON (${cause.message})`, cause });
    }
  }

  // Checked ahead of the schema walk: a manifest of another version has
  // another shape, so its version is the only meaningful diagnostic.
  #checkSchemaVersion(manifest, fail) {
    if (isObject(manifest) && Object.hasOwn(manifest, 'schemaVersion') && manifest.schemaVersion !== SCHEMA_VERSION) {
      fail('schemaVersion', `unknown schema version ${JSON.stringify(manifest.schemaVersion)}`);
    }
  }

  #check(value, schema, field, fail) {
    if (!schema.fields) {
      if (!schema.accepts(value)) {
        fail(field, `must be ${schema.expected}`);
      }

      return;
    }

    if (!isObject(value)) {
      fail(field, 'must be an object');
    }

    for (const key of Object.keys(value)) {
      if (!Object.hasOwn(schema.fields, key)) {
        fail(fieldName(field, key), schema.unknownReason ?? 'unknown field');
      }
    }

    for (const [key, child] of Object.entries(schema.fields)) {
      if (!Object.hasOwn(value, key)) {
        fail(fieldName(field, key), 'missing required field');
      }

      this.#check(value[key], child, fieldName(field, key), fail);
    }
  }
}

export default AdapterManifestValidator;
