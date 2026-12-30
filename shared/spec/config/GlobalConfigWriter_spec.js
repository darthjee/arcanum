import { mkdir, readFile, readdir, rename, stat, writeFile } from 'node:fs/promises';
import path from 'node:path';
import ConfigError from '../../lib/config/ConfigError.js';
import GlobalConfigWriter from '../../lib/config/GlobalConfigWriter.js';
import Lock from '../../lib/file/Lock.js';
import LockTimeoutError from '../../lib/file/LockTimeoutError.js';
import { createTempDir, removeTempDir } from '../support/utils/tempDir.js';

describe('GlobalConfigWriter', () => {
  let dir;
  let home;
  let harnessDir;
  let harness;
  let shared;
  let env;
  let writer;
  let events;
  let lock;

  const KEY = { namespace: 'git', key: 'mode' };

  beforeEach(async () => {
    dir = await createTempDir();
    home = path.join(dir, 'home');
    harnessDir = path.join(home, '.claude');
    harness = path.join(harnessDir, 'arcanum-config.json');
    shared = path.join(home, '.arcanum', 'config.json');
    env = { HOME: home };
    events = [];
    lock = new Lock({ sleepMs: 5 });
    await mkdir(harnessDir, { recursive: true });
    writer = build();
  });

  afterEach(async () => {
    await removeTempDir(dir);
  });

  function build(overrides = {}) {
    const recording = {
      acquire: async (lockFile, options) => {
        await lock.acquire(lockFile, options);
        events.push(`acquire ${lockFile}`);
      },
      release: async (lockFile) => {
        events.push(`release ${lockFile}`);
        await lock.release(lockFile);
      }
    };

    return new GlobalConfigWriter({ env, lock: recording, ...overrides });
  }

  async function seed(file, contents) {
    await mkdir(path.dirname(file), { recursive: true });
    await writeFile(file, typeof contents === 'string' || Buffer.isBuffer(contents) ? contents : JSON.stringify(contents));
  }

  const git = (mode) => ({ git: { mode } });
  const read = async (file) => JSON.parse(await readFile(file, 'utf8'));
  const exists = (file) => stat(file).then(() => true, () => false);

  async function rejection(promise) {
    return promise.then(() => fail('expected a rejection'), (error) => error);
  }

  async function expectCode(promise, code, file) {
    const error = await rejection(promise);

    expect(error).toBeInstanceOf(ConfigError);
    expect(error.code).toEqual(code);
    expect(error.file).toEqual(file);
  }

  it('defaults to the process environment', () => {
    expect(new GlobalConfigWriter()._env).toBe(process.env);
  });

  describe('inside a container', () => {
    let mutate;

    beforeEach(() => {
      env = { ARCANUM_IN_DOCKER: '1', ARCANUM_HOST_HOME: home, CLAUDE_CONFIG_DIR: harnessDir };
      mutate = jasmine.createSpy('mutate').and.returnValue('b');
      writer = build({
        fs: Object.fromEntries(['readFile', 'writeFile', 'rename', 'mkdir', 'stat']
          .map((name) => [name, jasmine.createSpy(name).and.throwError(`${name} must not be called`)]))
      });
    });

    const targets = () => [
      ['the default target', {}, null],
      ['the shared target', { shared: true }, 'shared'],
      ['an explicit harness target', { claudeConfigDir: harnessDir }, 'harness'],
      ['a missing explicit harness directory', { claudeConfigDir: path.join(dir, 'nope') }, 'harness']
    ];

    async function expectUntouched() {
      expect(events).toEqual([]);
      expect(await readdir(home)).toEqual(['.claude']);
      expect(await readdir(harnessDir)).toEqual([]);
    }

    it('refuses write on every target, touching nothing', async () => {
      for (const [name, target, origin] of targets()) {
        expect(await writer.write({ ...KEY, value: 'b', ...target })).withContext(name).toEqual(
          { changed: false, file: null, origin, previous: undefined, skipped: 'container' }
        );
      }

      await expectUntouched();
    });

    it('refuses update on every target without calling mutate', async () => {
      for (const [name, target, origin] of targets()) {
        expect(await writer.update({ ...KEY, mutate, ...target })).withContext(name).toEqual(
          { changed: false, file: null, origin, previous: undefined, value: undefined, skipped: 'container' }
        );
      }

      expect(mutate).not.toHaveBeenCalled();
      await expectUntouched();
    });

    it('refuses unset on every target', async () => {
      for (const [name, target, origin] of targets()) {
        expect(await writer.unset({ ...KEY, ...target })).withContext(name).toEqual({
          changed: false, file: null, origin, previous: undefined, remaining: null, sharedUnchecked: false,
          skipped: 'container'
        });
      }

      await expectUntouched();
    });

    it('leaves existing files as they are, with no lock or temporary file', async () => {
      await seed(harness, git('a'));
      await seed(shared, git('s'));

      await writer.write({ ...KEY, value: 'b' });
      await writer.unset({ ...KEY });

      expect(await read(harness)).toEqual(git('a'));
      expect(await read(shared)).toEqual(git('s'));
      expect(await readdir(harnessDir)).toEqual(['arcanum-config.json']);
      expect(await readdir(path.dirname(shared))).toEqual(['config.json']);
    });

    it('still rejects two explicit targets', async () => {
      const error = await rejection(writer.write({ ...KEY, value: 'b', shared: true, claudeConfigDir: harnessDir }));

      expect(error).toBeInstanceOf(TypeError);
    });
  });

  describe('#write', () => {
    it('writes the harness file when it defines the key, keeping content and order', async () => {
      await seed(harness, { z: 1, git: { other: true, mode: 'a' } });
      await seed(shared, git('s'));

      const result = await writer.write({ ...KEY, value: 'b' });

      expect(result).toEqual({ changed: true, file: harness, origin: 'harness', previous: 'a', skipped: null });
      expect(await readFile(harness, 'utf8')).toEqual(
        `${JSON.stringify({ z: 1, git: { other: true, mode: 'b' } }, null, 2)}\n`
      );
      expect(await read(shared)).toEqual(git('s'));
      expect(await exists(`${harness}.tmp`)).toBeFalse();
    });

    for (const value of ['', false, 0, []]) {
      it(`counts ${JSON.stringify(value)} as defined`, async () => {
        await seed(harness, git(value));

        expect((await writer.write({ ...KEY, value: 'b' })).origin).toEqual('harness');
      });
    }

    for (const [name, contents] of [['omits', {}], ['holds null for', git(null)], ['has a scalar above', { git: 'x' }]]) {
      it(`writes the shared file when the harness file ${name} the key`, async () => {
        await seed(harness, contents);

        const result = await writer.write({ ...KEY, value: 'b' });

        expect(result).toEqual({ changed: true, file: shared, origin: 'shared', previous: undefined, skipped: null });
        expect(await read(shared)).toEqual(git('b'));
        expect(await read(harness)).toEqual(contents);
      });
    }

    it('locks harness then shared, holding the first over the second', async () => {
      await seed(shared, {});

      await writer.write({ ...KEY, value: 'b' });

      expect(events).toEqual([
        `acquire ${harness}.lock`, `acquire ${shared}.lock`, `release ${shared}.lock`, `release ${harness}.lock`
      ]);
    });

    it('writes nothing when the target already holds the value', async () => {
      await seed(harness, git('a'));

      const result = await writer.write({ ...KEY, value: 'a' });

      expect(result).toEqual({ changed: false, file: null, origin: 'harness', previous: 'a', skipped: null });
      expect(await readFile(harness, 'utf8')).toEqual(JSON.stringify(git('a')));
    });

    it('writes top-level and dotted keys', async () => {
      await writer.write({ key: 'a.b', value: 1 });
      await writer.write({ namespace: 'n', key: 'c.d', value: 2 });

      expect(await read(shared)).toEqual({ a: { b: 1 }, n: { c: { d: 2 } } });
    });

    it('targets the shared file with shared, taking only its lock', async () => {
      await seed(harness, git('a'));

      const result = await writer.write({ ...KEY, value: 'b', shared: true });

      expect(result.file).toEqual(shared);
      expect(events).toEqual([`acquire ${shared}.lock`, `release ${shared}.lock`]);
      expect(await read(harness)).toEqual(git('a'));
    });

    it('targets the harness file with claudeConfigDir', async () => {
      const result = await writer.write({ ...KEY, value: 'b', claudeConfigDir: harnessDir });

      expect(result.file).toEqual(harness);
      expect(events).toEqual([`acquire ${harness}.lock`, `release ${harness}.lock`]);
      expect(await exists(path.dirname(shared))).toBeFalse();
    });

    it('writes nothing with claudeConfigDir when the value is already there', async () => {
      await seed(harness, git('a'));

      const result = await writer.write({ ...KEY, value: 'a', claudeConfigDir: harnessDir });

      expect(result.changed).toBeFalse();
    });

    it('does not treat CLAUDE_CONFIG_DIR as an explicit target', async () => {
      env.CLAUDE_CONFIG_DIR = path.join(dir, 'account');
      await mkdir(env.CLAUDE_CONFIG_DIR);

      expect((await writer.write({ ...KEY, value: 'b' })).file).toEqual(shared);
    });

    it('rejects both explicit targets', async () => {
      const error = await rejection(writer.write({ ...KEY, value: 'b', shared: true, claudeConfigDir: harnessDir }));

      expect(error).toBeInstanceOf(TypeError);
    });

    it('uses the shared file without creating a missing harness directory', async () => {
      await removeTempDir(harnessDir);

      expect((await writer.write({ ...KEY, value: 'b' })).file).toEqual(shared);
      expect((await writer.write({ ...KEY, value: 'c' })).file).toEqual(shared);
      expect(events).toEqual([`acquire ${shared}.lock`, `release ${shared}.lock`, `acquire ${shared}.lock`, `release ${shared}.lock`]);
      expect(await exists(harnessDir)).toBeFalse();
    });

    it('uses the shared file when the harness location is not a directory', async () => {
      await removeTempDir(harnessDir);
      await writeFile(harnessDir, 'x');

      expect((await writer.write({ ...KEY, value: 'b' })).file).toEqual(shared);
    });

    it('refuses a missing explicit directory', async () => {
      const missing = path.join(dir, 'nope');

      await expectCode(
        writer.write({ ...KEY, value: 'b', claudeConfigDir: missing }),
        'UNWRITABLE',
        path.join(missing, 'arcanum-config.json')
      );
      expect(await exists(missing)).toBeFalse();
    });

    it('refuses when ~/.arcanum is not a directory', async () => {
      await writeFile(path.dirname(shared), 'x');

      await expectCode(writer.write({ ...KEY, value: 'b' }), 'UNWRITABLE', shared);
    });

    it('refuses when ~/.arcanum cannot be created', async () => {
      writer = build({ fs: { mkdir: () => Promise.reject(new Error('denied')) } });

      await expectCode(writer.write({ ...KEY, value: 'b' }), 'UNWRITABLE', shared);
    });

    it('refuses when the harness directory cannot be inspected', async () => {
      const denied = Object.assign(new Error('denied'), { code: 'EACCES' });

      writer = build({ fs: { stat: () => Promise.reject(denied) } });

      await expectCode(writer.write({ ...KEY, value: 'b' }), 'MALFORMED', harness);
    });

    it('refuses to write through a non-object', async () => {
      await seed(shared, { git: 'x' });

      await expectCode(writer.write({ ...KEY, value: 'b' }), 'NOT_AN_OBJECT', shared);
      expect(await read(shared)).toEqual({ git: 'x' });
    });

    const malformed = [
      ['invalid JSON', '{'],
      ['an array', '[]'],
      ['null', 'null'],
      ['not UTF-8', Buffer.from([0xff, 0xfe, 0x7b])]
    ];

    for (const [name, contents] of malformed) {
      it(`refuses a default write when the harness file is ${name}`, async () => {
        await seed(harness, contents);

        await expectCode(writer.write({ ...KEY, value: 'b' }), 'MALFORMED', harness);
        expect(await readFile(harness)).toEqual(Buffer.from(contents));
        expect(await exists(path.dirname(shared))).toBeFalse();
      });

      it(`refuses a shared write when the shared file is ${name}`, async () => {
        await seed(shared, contents);

        await expectCode(writer.write({ ...KEY, value: 'b' }), 'MALFORMED', shared);
        expect(await readFile(shared)).toEqual(Buffer.from(contents));
      });
    }

    it('refuses an unreadable file', async () => {
      await mkdir(harness);

      await expectCode(writer.write({ ...KEY, value: 'b' }), 'MALFORMED', harness);
    });

    it('still writes the harness file when the shared one is malformed', async () => {
      await seed(harness, git('a'));
      await seed(shared, '{');

      expect((await writer.write({ ...KEY, value: 'b' })).file).toEqual(harness);
    });

    it('accepts an empty file and a BOM', async () => {
      await seed(harness, ' \n');
      await seed(shared, '\uFEFF{"keep":1}');

      await writer.write({ ...KEY, value: 'b' });

      expect(await read(shared)).toEqual({ keep: 1, ...git('b') });
    });

    it('skips a shared target without HOME', async () => {
      env = { CLAUDE_CONFIG_DIR: harnessDir };
      writer = build();

      expect(await writer.write({ ...KEY, value: 'b' })).toEqual(
        { changed: false, file: null, origin: 'shared', previous: undefined, skipped: 'unresolved' }
      );
      expect(await readdir(harnessDir)).toEqual([]);
    });

    it('writes the harness file without HOME when it defines the key', async () => {
      env = { CLAUDE_CONFIG_DIR: harnessDir };
      writer = build();
      await seed(harness, git('a'));

      expect((await writer.write({ ...KEY, value: 'b' })).file).toEqual(harness);
    });

    it('skips when neither file resolves', async () => {
      env = {};
      writer = build();

      expect((await writer.write({ ...KEY, value: 'b' })).skipped).toEqual('unresolved');
      expect(events).toEqual([]);
    });

    it('keeps every concurrent write', async () => {
      await Promise.all(['a', 'b', 'c', 'd'].map((key) => build().write({ namespace: 'git', key, value: key })));

      expect(await read(shared)).toEqual({ git: { a: 'a', b: 'b', c: 'c', d: 'd' } });
    });

    it('times out on a held lock of either file, naming it', async () => {
      const holder = new Lock();

      for (const file of [harness, shared]) {
        await holder.acquire(`${file}.lock`);

        const error = await rejection(writer.write({ ...KEY, value: 'b', timeoutMs: 10 }));

        expect(error).toBeInstanceOf(LockTimeoutError);
        expect(error.message).toContain(`${file}.lock`);
        await holder.release(`${file}.lock`);
      }

      expect(await exists(shared)).toBeFalse();
    });

    it('writes atomically through a temporary file', async () => {
      const renames = [];

      writer = build({ fs: { rename: (from, to) => { renames.push([from, to]); return rename(from, to); } } });
      await writer.write({ ...KEY, value: 'b' });

      expect(renames).toEqual([[`${shared}.tmp`, shared]]);
    });
  });

  describe('#update', () => {
    const append = (current = []) => [...current, 'new'];

    it('seeds from the harness file when it defines the key', async () => {
      await seed(harness, git(['h']));
      await seed(shared, git(['s']));

      expect(await writer.update({ ...KEY, mutate: append })).toEqual({
        changed: true, file: harness, origin: 'harness', previous: ['h'], value: ['h', 'new'], skipped: null
      });
    });

    it('seeds from the shared file otherwise, and with shared', async () => {
      await seed(shared, git(['s']));

      expect((await writer.update({ ...KEY, mutate: append })).file).toEqual(shared);

      await seed(harness, git(['h']));

      expect((await writer.update({ ...KEY, mutate: append, shared: true })).value).toEqual(['s', 'new', 'new']);
    });

    it('stores an override seeded from the shared value with claudeConfigDir', async () => {
      await seed(shared, git(['s']));

      const result = await writer.update({ ...KEY, mutate: append, claudeConfigDir: harnessDir });

      expect(result.file).toEqual(harness);
      expect(result.previous).toEqual(['s']);
      expect(await read(harness)).toEqual(git(['s', 'new']));
      expect(await read(shared)).toEqual(git(['s']));
      expect(events).toEqual([
        `acquire ${harness}.lock`, `acquire ${shared}.lock`, `release ${shared}.lock`, `release ${harness}.lock`
      ]);
    });

    it('ignores a malformed or unresolved shared file with claudeConfigDir', async () => {
      await seed(shared, '{');

      expect((await writer.update({ ...KEY, mutate: append, claudeConfigDir: harnessDir })).value).toEqual(['new']);

      env = {};
      writer = build();

      expect((await writer.update({ key: 'x', mutate: append, claudeConfigDir: harnessDir })).value).toEqual(['new']);
    });

    it('writes and creates nothing when unchanged', async () => {
      const result = await writer.update({ ...KEY, mutate: (current) => current ?? [], shared: true });

      expect(result.changed).toBeTrue();
      await removeTempDir(path.dirname(shared));
      await seed(harness, git(1));

      expect(await writer.update({ ...KEY, mutate: (current) => current })).toEqual(
        { changed: false, file: null, origin: 'harness', previous: 1, value: 1, skipped: null }
      );
      await seed(harness, git(null));

      expect((await writer.update({ ...KEY, mutate: () => null, claudeConfigDir: harnessDir })).changed).toBeFalse();
      expect((await writer.update({ namespace: 'n', key: 'k', mutate: (current) => current ?? null })).changed)
        .toBeTrue();
    });

    it('creates nothing when mutate throws', async () => {
      const error = await rejection(writer.update({ ...KEY, mutate: () => { throw new Error('stop'); } }));

      expect(error.message).toEqual('stop');
      expect(await exists(path.dirname(shared))).toBeFalse();
    });

    it('recomputes when the shared file appears before the lock', async () => {
      writer = build({
        fs: {
          mkdir: async (target, options) => {
            await mkdir(target, options);
            await writeFile(shared, JSON.stringify(git(['other'])));
          }
        }
      });

      await writer.update({ ...KEY, mutate: append });

      expect(await read(shared)).toEqual(git(['other', 'new']));
    });

    it('rejects an undefined result', async () => {
      expect(await rejection(writer.update({ ...KEY, mutate: () => undefined }))).toBeInstanceOf(TypeError);
      expect(await exists(path.dirname(shared))).toBeFalse();
    });

    it('does not call mutate when skipped', async () => {
      env = {};
      const mutate = jasmine.createSpy('mutate');

      const result = await build().update({ ...KEY, mutate });

      expect(result.skipped).toEqual('unresolved');
      expect(mutate).not.toHaveBeenCalled();
    });
  });

  describe('#unset', () => {
    const nothing = { changed: false, file: null, previous: undefined, remaining: null, sharedUnchecked: false };

    it('removes from the harness file and reports the shared value, then removes that', async () => {
      await seed(harness, git('h'));
      await seed(shared, git('s'));

      expect(await writer.unset(KEY)).toEqual({
        changed: true,
        file: harness,
        origin: 'harness',
        previous: 'h',
        remaining: { origin: 'shared', file: shared, value: 's' },
        sharedUnchecked: false
      });
      expect(await writer.unset(KEY)).toEqual(
        { ...nothing, changed: true, file: shared, origin: 'shared', previous: 's' }
      );
      expect(await read(harness)).toEqual({ git: {} });
      expect(await read(shared)).toEqual({ git: {} });
    });

    it('removes from the shared file, keeping a harness null', async () => {
      await seed(harness, git(null));
      await seed(shared, git('s'));

      expect((await writer.unset(KEY)).file).toEqual(shared);
      expect(await read(harness)).toEqual(git(null));
    });

    it('removes a harness null before a shared one', async () => {
      await seed(harness, git(null));
      await seed(shared, git(null));

      expect((await writer.unset(KEY)).origin).toEqual('harness');
      expect((await writer.unset(KEY)).origin).toEqual('shared');
    });

    it('writes and creates nothing when neither file holds the key', async () => {
      expect(await writer.unset(KEY)).toEqual({ ...nothing, origin: 'harness' });
      expect(await exists(path.dirname(shared))).toBeFalse();
      expect(await exists(harness)).toBeFalse();
    });

    it('looks at the shared file without a harness location', async () => {
      env = {};

      expect(await build().unset(KEY)).toEqual({ ...nothing, origin: 'shared' });
    });

    it('works on the harness file without HOME', async () => {
      env = { CLAUDE_CONFIG_DIR: harnessDir };
      writer = build();
      await seed(harness, { git: { mode: 'h' }, other: null });

      expect((await writer.unset(KEY)).file).toEqual(harness);
      expect((await writer.unset({ key: 'other' })).file).toEqual(harness);
      expect((await writer.unset(KEY)).changed).toBeFalse();

      await seed(harness, git('h'));

      expect((await writer.unset({ ...KEY, claudeConfigDir: harnessDir })).changed).toBeTrue();
    });

    it('touches only the named file and reports the other', async () => {
      await seed(harness, git('h'));
      await seed(shared, git('s'));

      const fromShared = await writer.unset({ ...KEY, shared: true });

      expect(fromShared.file).toEqual(shared);
      expect(fromShared.remaining).toEqual({ origin: 'harness', file: harness, value: 'h' });
      expect(events).toEqual([`acquire ${shared}.lock`, `release ${shared}.lock`]);

      await seed(shared, git('s'));
      const fromHarness = await writer.unset({ ...KEY, claudeConfigDir: harnessDir });

      expect(fromHarness.file).toEqual(harness);
      expect(fromHarness.remaining).toEqual({ origin: 'shared', file: shared, value: 's' });

      const again = await writer.unset({ ...KEY, claudeConfigDir: harnessDir });

      expect(again.changed).toBeFalse();
      expect(again.remaining.value).toEqual('s');
      expect(await read(shared)).toEqual(git('s'));
    });

    it('reports nothing to remove with shared', async () => {
      expect(await writer.unset({ ...KEY, shared: true })).toEqual({ ...nothing, origin: 'shared' });
      expect(await exists(path.dirname(shared))).toBeFalse();
    });

    it('marks an unresolved shared target as unchecked', async () => {
      env = {};

      expect(await build().unset({ ...KEY, shared: true })).toEqual(
        { ...nothing, origin: 'shared', sharedUnchecked: true }
      );
    });

    it('succeeds on the harness file with a malformed shared one', async () => {
      await seed(shared, '{');

      for (const contents of [git('h'), git(null)]) {
        await seed(harness, contents);

        const result = await writer.unset(KEY);

        expect(result.file).toEqual(harness);
        expect(result.sharedUnchecked).toBeTrue();
      }

      expect(await readFile(shared, 'utf8')).toEqual('{');
    });

    it('refuses a malformed file it would touch', async () => {
      await seed(shared, '{');

      await expectCode(writer.unset(KEY), 'MALFORMED', shared);
      await expectCode(writer.unset({ ...KEY, shared: true }), 'MALFORMED', shared);

      await seed(harness, '{');

      await expectCode(writer.unset(KEY), 'MALFORMED', harness);
      await expectCode(writer.unset({ ...KEY, claudeConfigDir: harnessDir }), 'MALFORMED', harness);
    });

    it('refuses a missing explicit directory', async () => {
      const missing = path.join(dir, 'nope');

      await expectCode(
        writer.unset({ ...KEY, claudeConfigDir: missing }),
        'UNWRITABLE',
        path.join(missing, 'arcanum-config.json')
      );
    });
  });
});
