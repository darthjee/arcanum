import { mkdir } from 'node:fs/promises';
import path from 'node:path';
import ProofRecords from '../../../../lib/utils/adapter/ProofRecords.js';
import { writeProofs } from '../../../support/factories/capabilityCheck.js';
import { createTempDir, removeTempDir } from '../../../support/utils/tempDir.js';

describe('ProofRecords', () => {
  let rootDir;
  let records;

  beforeEach(async () => {
    rootDir = await createTempDir('arcanum-core-proof-records-');
    records = new ProofRecords({ rootDir });
  });

  afterEach(async () => {
    await removeTempDir(rootDir);
  });

  it('reads the proof ids', async () => {
    await writeProofs(rootDir, ['pi.tty.prompt']);

    expect(await records.load('pi')).toEqual(new Set(['pi.tty.prompt']));
  });

  it('proves nothing without a file', async () => {
    expect(await records.load('pi')).toEqual(new Set());
  });

  ['nope', '{}', '[1]', '[""]'].forEach((content) => {
    it(`refuses ${content}`, async () => {
      await writeProofs(rootDir, content);

      await expectAsync(records.load('pi')).toBeRejectedWithError(/invalid proof records: .*proofs\.json/);
    });
  });

  it('refuses an unreadable file', async () => {
    await mkdir(path.join(rootDir, 'adapters', 'pi', 'proofs.json'), { recursive: true });

    await expectAsync(records.load('pi')).toBeRejectedWithError(/cannot read file \(EISDIR\)/);
  });
});
