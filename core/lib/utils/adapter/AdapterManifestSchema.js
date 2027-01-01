// The version-1 schema of `adapters/<harness>/adapter.json`, shared by
// every harness. A node is either an object (`fields`: every one of them
// required, no other allowed) or a leaf (`accepts` plus the `expected`
// description used in diagnostics).
import path from 'node:path';
import { CAPABILITIES, CAPABILITY_STATUSES } from './CapabilityVocabulary.js';

const SCHEMA_VERSION = 1;
const HARNESS_NAME = /^[a-z0-9]+(-[a-z0-9]+)*$/;
const VERSION = /^\d+\.\d+\.\d+$/;

const isNonEmptyString = (value) => typeof value === 'string' && value.trim() !== '';

const harnessName = {
  accepts: (value) => typeof value === 'string' && HARNESS_NAME.test(value),
  expected: 'lowercase words joined by single hyphens'
};

const version = {
  accepts: (value) => typeof value === 'string' && VERSION.test(value),
  expected: 'an X.Y.Z version string'
};

const relativePath = {
  accepts: (value) => isNonEmptyString(value) && !path.isAbsolute(value),
  expected: 'a non-empty relative path'
};

const text = {
  accepts: isNonEmptyString,
  expected: 'a non-empty string'
};

const status = {
  accepts: (value) => CAPABILITY_STATUSES.includes(value),
  expected: `one of ${CAPABILITY_STATUSES.join(', ')}`
};

const capability = { fields: { status, mechanism: text, proof: text } };

const ADAPTER_MANIFEST_SCHEMA = {
  fields: {
    schemaVersion: {
      accepts: (value) => value === SCHEMA_VERSION,
      expected: `${SCHEMA_VERSION}`
    },
    harness: harnessName,
    adapterVersion: version,
    harnessVersion: { fields: { min: version, exactForConformance: version } },
    discovery: { fields: { skillRoot: relativePath, canonicalSource: relativePath } },
    capabilities: {
      fields: Object.fromEntries(CAPABILITIES.map((id) => [id, capability])),
      unknownReason: 'unknown capability identifier'
    }
  }
};

export { ADAPTER_MANIFEST_SCHEMA, HARNESS_NAME, SCHEMA_VERSION };
