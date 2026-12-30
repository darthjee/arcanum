import { chmod, mkdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import ConfigChain from '../../../shared/lib/config/ConfigChain.js';
import { FileError } from '../../lib/exitCodes.js';
import {
  chainEnv, isMalformed, lookupKey, lookupTier, malformedReason, readGlobalSources, readTier, readTierForWrite,
  readTierTolerant, tierFile, tierSources
} from '../../lib/tierFiles.js';
import { removeDir, tmpDir } from '../support/fixtures.js';

describe('tierFiles', () => {
  let tmp;
  let file;

  beforeEach(async () => {
    tmp = await tmpDir();
    file = path.join(tmp, 'arcanum-config.json');
  });

  afterEach(async () => {
    await removeDir(tmp);
  });

  describe('tierFile', () => {
    it('matches ConfigChain\'s tier paths', () => {
      const targets = { account: { dir: '/acct' }, repo: { root: '/repo' } };
      const chain = new ConfigChain({ env: { CLAUDE_CONFIG_DIR: '/acct' } });

      expect(['local', 'repo', 'global'].map((tier) => tierFile(tier, targets))).toEqual(chain._tierFiles('/repo'));
    });

    it('is null without a target', () => {
      const targets = { account: { dir: null }, repo: { root: null } };

      expect(tierFile('global', targets)).toBeNull();
      expect(tierFile('repo', targets)).toBeNull();
      expect(tierFile('local', targets)).toBeNull();
    });
  });

  describe('readGlobalSources', () => {
    const harness = { file: '/acct/arcanum-config.json', read: { data: {} } };
    const warn = () => {};

    it('adds the shared file, a relative HOME resolved against cwd', async () => {
      await mkdir(path.join(tmp, 'home', '.arcanum'), { recursive: true });
      await writeFile(path.join(tmp, 'home', '.arcanum', 'config.json'), '{"a":1}');

      const [first, second] = await readGlobalSources(harness, { env: { HOME: 'home' }, cwd: tmp, warn });

      expect(first).toEqual({ origin: 'harness', ...harness });
      expect(second).toEqual({
        origin: 'shared',
        file: path.join(tmp, 'home', '.arcanum', 'config.json'),
        read: { state: 'ok', data: { a: 1 }, error: null }
      });
    });

    it('leaves the shared file unresolved without HOME', async () => {
      const [, shared] = await readGlobalSources(harness, { env: { HOME: '' }, cwd: tmp, warn });

      expect(shared).toEqual({ origin: 'shared', file: null, read: { state: 'missing', data: {}, error: null } });
    });
  });

  describe('tierSources and lookupTier', () => {
    const source = (origin, file, data) => ({ origin, file, read: { data } });
    const global = (harness, shared, files = ['/h', '/s']) => ({
      file: files[0],
      read: { data: harness },
      sources: [source('harness', files[0], harness), source('shared', files[1], shared)]
    });

    it('reads a single-file tier from its file alone, without origin or sources', () => {
      const entry = { file: '/r', read: { data: { a: 1 } } };

      expect(tierSources(entry)).toEqual([entry]);
      expect(lookupTier(entry, 'a')).toEqual({ set: true, value: 1, file: '/r' });
    });

    it('lets the harness file win', () => {
      expect(lookupTier(global({ a: 1 }, { a: 2 }), 'a')).toEqual({
        set: true,
        value: 1,
        file: '/h',
        origin: 'harness',
        sources: { harness: { set: true, value: 1, file: '/h' }, shared: { set: true, value: 2, file: '/s' } }
      });
    });

    ['', false, 0, []].forEach((value) => {
      it(`counts ${JSON.stringify(value)} as defined`, () => {
        expect(lookupTier(global({ a: value }, { a: 'x' }), 'a').origin).toBe('harness');
      });
    });

    it('falls back to the shared file past null, never merging', () => {
      const found = lookupTier(global({ a: null, o: { x: 1 } }, { a: 2, o: { y: 2 } }), 'a');

      expect([found.value, found.origin, found.file]).toEqual([2, 'shared', '/s']);
      expect(lookupTier(global({ o: { x: 1 } }, { o: { y: 2 } }), 'o').value).toEqual({ x: 1 });
    });

    it('names the harness file when unset, or the shared one without a harness location', () => {
      expect(lookupTier(global({}, {}), 'a').file).toBe('/h');
      expect(lookupTier(global({}, {}, [null, '/s']), 'a').file).toBe('/s');
      expect('origin' in lookupTier(global({}, {}), 'a')).toBeFalse();
    });
  });

  describe('chainEnv', () => {
    it('carries the account directory and HOME only', () => {
      expect(chainEnv({ dir: '/acct' }, { HOME: '/home/x', OTHER: '1' })).toEqual({ CLAUDE_CONFIG_DIR: '/acct', HOME: '/home/x' });
      expect(chainEnv({ dir: null }, {})).toEqual({});
    });
  });

  describe('readTier', () => {
    it('reads an object', async () => {
      await writeFile(file, '{"a":{"b":1}}');

      expect(await readTier(file)).toEqual({ state: 'ok', data: { a: { b: 1 } }, error: null });
    });

    it('treats a missing file as an empty tier', async () => {
      expect(await readTier(file)).toEqual({ state: 'missing', data: {}, error: null });
    });

    it('treats no target as an empty tier', async () => {
      expect((await readTier(null)).state).toBe('missing');
    });

    ['', '  \n'].forEach((content) => {
      it(`treats ${JSON.stringify(content)} as an empty tier`, async () => {
        await writeFile(file, content);

        expect(await readTier(file)).toEqual({ state: 'empty', data: {}, error: null });
      });
    });

    it('strips a UTF-8 BOM', async () => {
      await writeFile(file, '﻿{"a":1}');

      expect(await readTier(file)).toEqual({ state: 'ok', data: { a: 1 }, error: null });
    });

    it('reports invalid JSON with its line', async () => {
      await writeFile(file, '{\n"a": 1,\n}');

      expect(await readTier(file)).toEqual({ state: 'invalid_json', data: {}, error: 'line 3' });
    });

    [['null', 'null'], ['[1]', 'array'], ['"s"', '"s"'], ['42', '42'], ['true', 'true']].forEach(([content, got]) => {
      it(`reports a ${content} top level as not an object`, async () => {
        await writeFile(file, content);

        expect(await readTier(file)).toEqual({ state: 'not_object', data: {}, error: got });
      });
    });

    it('reports a directory as unreadable', async () => {
      await mkdir(file);

      expect((await readTier(file)).state).toBe('unreadable');
    });

    if (process.getuid && process.getuid() !== 0) {
      it('reports a file without read permission as unreadable', async () => {
        await writeFile(file, '{}');
        await chmod(file, 0o000);

        expect(await readTier(file)).toEqual({ state: 'unreadable', data: {}, error: 'EACCES' });
      });
    }

    it('reports a non-UTF-8 file', async () => {
      await writeFile(file, Buffer.from([0x7b, 0xff, 0x7d]));

      expect((await readTier(file)).state).toBe('not_utf8');
    });
  });

  describe('isMalformed', () => {
    it('is true only for the malformed states', () => {
      expect(['ok', 'missing', 'empty', 'invalid_json', 'not_object', 'unreadable', 'not_utf8'].map(isMalformed))
        .toEqual([false, false, false, true, true, true, true]);
    });
  });

  describe('malformedReason', () => {
    it('names the file and the problem', () => {
      expect(malformedReason('/f', { state: 'invalid_json', error: 'line 3' })).toBe('/f is not valid JSON (line 3)');
      expect(malformedReason('/f', { state: 'not_object', error: 'array' })).toBe('/f is not a JSON object (got array)');
      expect(malformedReason('/f', { state: 'not_utf8', error: null })).toBe('/f is not UTF-8');
      expect(malformedReason('/f', { state: 'unreadable', error: 'EISDIR' })).toBe('/f is unreadable (EISDIR)');
    });
  });

  describe('readTierTolerant', () => {
    it('warns on a malformed file and reads it as empty', async () => {
      const warnings = [];

      await writeFile(file, '[1]');

      expect((await readTierTolerant(file, (message) => warnings.push(message))).data).toEqual({});
      expect(warnings).toEqual([`${file} is not a JSON object (got array); ignoring it`]);
    });

    it('is silent on a missing file', async () => {
      const warnings = [];

      await readTierTolerant(file, (message) => warnings.push(message));

      expect(warnings).toEqual([]);
    });
  });

  describe('readTierForWrite', () => {
    it('refuses a malformed file, leaving its bytes unchanged', async () => {
      await writeFile(file, '{oops');

      await expectAsync(readTierForWrite(file)).toBeRejectedWithError(FileError, /refusing to overwrite it/);
      expect(await readFile(file, 'utf8')).toBe('{oops');
    });

    it('accepts an empty file', async () => {
      await writeFile(file, '');

      expect((await readTierForWrite(file)).state).toBe('empty');
    });
  });

  describe('lookupKey', () => {
    const data = { a: { b: 1, n: null, s: 'x' }, arr: [1] };

    it('resolves a dotted key', () => {
      expect(lookupKey(data, 'a.b')).toEqual({ set: true, value: 1 });
    });

    it('treats null and missing as unset', () => {
      expect(lookupKey(data, 'a.n')).toEqual({ set: false, value: null });
      expect(lookupKey(data, 'a.z')).toEqual({ set: false, value: null });
      expect(lookupKey(data, 'a.s.x')).toEqual({ set: false, value: null });
      expect(lookupKey(data, 'arr.0')).toEqual({ set: false, value: null });
    });
  });
});
