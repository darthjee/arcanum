import { ADAPTER_MANIFEST_SCHEMA, HARNESS_NAME, SCHEMA_VERSION } from '../../../../lib/utils/adapter/AdapterManifestSchema.js';
import { CAPABILITIES } from '../../../../lib/utils/adapter/CapabilityVocabulary.js';

const { fields } = ADAPTER_MANIFEST_SCHEMA;

describe('AdapterManifestSchema', () => {
  it('is version 1', () => {
    expect(SCHEMA_VERSION).toEqual(1);
    expect(fields.schemaVersion.accepts(1)).toBeTrue();
    expect(fields.schemaVersion.accepts('1')).toBeFalse();
  });

  it('declares the top-level fields', () => {
    expect(Object.keys(fields)).toEqual([
      'schemaVersion', 'harness', 'adapterVersion', 'harnessVersion', 'discovery', 'capabilities'
    ]);
  });

  it('declares every capability with status, mechanism and proof', () => {
    expect(Object.keys(fields.capabilities.fields)).toEqual([...CAPABILITIES]);

    for (const capability of Object.values(fields.capabilities.fields)) {
      expect(Object.keys(capability.fields)).toEqual(['status', 'mechanism', 'proof']);
    }
  });

  it('accepts hyphenated lowercase harness names only', () => {
    for (const name of ['pi', 'claude-code']) {
      expect(HARNESS_NAME.test(name)).withContext(name).toBeTrue();
    }

    for (const name of ['', '..', '../pi', 'Pi', 'pi-', '-pi', 'a--b', 'a/b']) {
      expect(HARNESS_NAME.test(name)).withContext(name).toBeFalse();
    }
  });

  it('accepts three-part versions only', () => {
    expect(fields.adapterVersion.accepts('2.1.302')).toBeTrue();

    for (const value of ['1.0', '1.0.0-beta', 'v1.0.0', 1]) {
      expect(fields.adapterVersion.accepts(value)).withContext(`${value}`).toBeFalse();
    }
  });

  it('accepts non-empty relative discovery paths only', () => {
    const { skillRoot } = fields.discovery.fields;

    expect(skillRoot.accepts('../..')).toBeTrue();

    for (const value of ['', '  ', '/usr/skills', null]) {
      expect(skillRoot.accepts(value)).withContext(`${value}`).toBeFalse();
    }
  });
});
