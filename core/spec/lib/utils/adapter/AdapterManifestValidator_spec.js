import { mkdir } from 'node:fs/promises';
import path from 'node:path';
import AdapterManifestValidator from '../../../../lib/utils/adapter/AdapterManifestValidator.js';
import AdapterManifestError from '../../../../lib/utils/errors/AdapterManifestError.js';
import { buildAdapterManifest, writeAdapterManifest } from '../../../support/factories/adapterManifest.js';
import { captureRejection } from '../../../support/utils/captureRejection.js';
import { createTempDir, removeTempDir } from '../../../support/utils/tempDir.js';

const INVALID_CASES = [
  ['a missing top-level field', (m) => delete m.discovery, 'discovery', 'missing required field'],
  ['a missing schemaVersion', (m) => delete m.schemaVersion, 'schemaVersion', 'missing required field'],
  ['an unknown schemaVersion', (m) => (m.schemaVersion = 2), 'schemaVersion', 'unknown schema version 2'],
  ['a string schemaVersion', (m) => (m.schemaVersion = '1'), 'schemaVersion', 'unknown schema version "1"'],
  ['an unknown top-level field', (m) => (m.extra = true), 'extra', 'unknown field'],
  ['a __proto__ field', (m) => Object.defineProperty(m, '__proto__', { value: 1, enumerable: true }),
    '__proto__', 'unknown field'],
  ['an unknown nested field', (m) => (m.harnessVersion.max = '2.0.0'), 'harnessVersion.max', 'unknown field'],
  ['a harness unlike the folder', (m) => (m.harness = 'other'), 'harness', 'must equal the adapter folder name "pi"'],
  ['a bad adapterVersion', (m) => (m.adapterVersion = '0.1'), 'adapterVersion', 'must be an X.Y.Z version string'],
  ['a missing version', (m) => delete m.harnessVersion.min, 'harnessVersion.min', 'missing required field'],
  ['a non-object discovery', (m) => (m.discovery = []), 'discovery', 'must be an object'],
  ['an absolute path', (m) => (m.discovery.skillRoot = '/skills'), 'discovery.skillRoot',
    'must be a non-empty relative path'],
  ['a missing capability', (m) => delete m.capabilities['tty.prompt'], 'capabilities["tty.prompt"]',
    'missing required field'],
  ['an unknown capability', (m) => (m.capabilities['tty.promt'] = {}), 'capabilities["tty.promt"]',
    'unknown capability identifier'],
  ['an unknown capability field', (m) => (m.capabilities['tty.prompt'].note = 'x'),
    'capabilities["tty.prompt"].note', 'unknown field'],
  ['a bad status', (m) => (m.capabilities['tty.prompt'].status = 'partial'),
    'capabilities["tty.prompt"].status', 'must be one of native, emulated, unsupported'],
  ['an empty mechanism', (m) => (m.capabilities['tty.prompt'].mechanism = ''),
    'capabilities["tty.prompt"].mechanism', 'must be a non-empty string'],
  ['a missing proof', (m) => delete m.capabilities['tty.prompt'].proof,
    'capabilities["tty.prompt"].proof', 'missing required field']
];

describe('AdapterManifestValidator', () => {
  let rootDir;
  let validator;

  const manifestPath = () => path.join(rootDir, 'adapters', 'pi', 'adapter.json');

  const expectRejection = async (harness, { field, reason, at = manifestPath() }) => {
    const error = await captureRejection(validator.load(harness));

    expect(error).toBeInstanceOf(AdapterManifestError);
    expect(error.manifestPath).toEqual(at);
    expect(error.field).toEqual(field);
    expect(error.message).toContain([at, field].filter(Boolean).join(': '));
    expect(error.message).toContain(reason);
  };

  beforeEach(async () => {
    rootDir = await createTempDir();
    validator = new AdapterManifestValidator({ rootDir });
  });

  afterEach(async () => {
    await removeTempDir(rootDir);
  });

  it('returns a valid manifest', async () => {
    const manifest = buildAdapterManifest();

    await writeAdapterManifest(rootDir, manifest);

    await expectAsync(validator.load('pi')).toBeResolvedTo(manifest);
  });

  it('fails on a missing manifest', async () => {
    await expectRejection('pi', { reason: 'manifest not found' });
  });

  it('fails on an unreadable manifest', async () => {
    await mkdir(manifestPath(), { recursive: true });

    await expectRejection('pi', { reason: 'cannot read manifest (EISDIR)' });
  });

  it('fails on invalid JSON', async () => {
    await writeAdapterManifest(rootDir, '{ "schemaVersion": 1,');

    await expectRejection('pi', { reason: 'invalid JSON' });
  });

  it('fails on a non-object manifest', async () => {
    for (const content of ['null', '[]', '1']) {
      await writeAdapterManifest(rootDir, content);

      await expectRejection('pi', { reason: 'must be an object' });
    }
  });

  for (const [title, mutate, field, reason] of INVALID_CASES) {
    it(`fails on ${title}`, async () => {
      const manifest = buildAdapterManifest();

      mutate(manifest);
      await writeAdapterManifest(rootDir, manifest);

      await expectRejection('pi', { field, reason });
    });
  }

  it('refuses a bad harness name before building a path', async () => {
    for (const harness of ['../pi', 'Pi', '', undefined]) {
      const error = await captureRejection(validator.load(harness));

      expect(error).toBeInstanceOf(AdapterManifestError);
      expect(error.manifestPath).toBeUndefined();
      expect(error.field).toEqual('harness');
      expect(error.message).toContain('invalid harness name');
    }
  });
});
