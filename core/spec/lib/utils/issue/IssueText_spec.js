import { writeFile } from 'node:fs/promises';
import path from 'node:path';
import IssueText from '../../../../lib/utils/issue/IssueText.js';
import { createTempDir, removeTempDir } from '../../../support/utils/tempDir.js';

describe('IssueText.readBody', () => {
  let dir;

  beforeEach(async () => {
    dir = await createTempDir();
  });

  afterEach(async () => {
    await removeTempDir(dir);
  });

  it('returns the file contents with all trailing newlines stripped', async () => {
    const file = path.join(dir, 'body.md');
    await writeFile(file, 'a\n\nb\n\n\n');

    await expectAsync(IssueText.readBody(file)).toBeResolvedTo('a\n\nb');
  });

  it('throws file-not-found when the file cannot be read', async () => {
    const file = path.join(dir, 'missing.md');

    await expectAsync(IssueText.readBody(file)).toBeRejectedWithError(`Error: file not found: ${file}`);
  });
});

describe('IssueText.rawString', () => {
  it('renders null/undefined as the literal string "null"', () => {
    expect(IssueText.rawString(null)).toEqual('null');
    expect(IssueText.rawString(undefined)).toEqual('null');
  });

  it('stringifies any other value', () => {
    expect(IssueText.rawString(42)).toEqual('42');
    expect(IssueText.rawString('open')).toEqual('open');
  });
});

describe('IssueText.normalizeTitle', () => {
  it('sanitizes a title with symbols/uppercase/unicode into a safe filename slug', () => {
    expect(IssueText.normalizeTitle('Weird///Title!! ÜBER (v2)')).toEqual('weird-title-ber-v2');
  });
});
