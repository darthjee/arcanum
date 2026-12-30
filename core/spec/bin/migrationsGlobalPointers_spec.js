import path from 'node:path';
import { MigrationRunnerWorld } from '../support/factories/migrationRunnerWorld.js';

// Contract spec for the migration runner's per-file global pointers
// (issue #1124): which of the harness and shared pointers a "global"
// entry is satisfied by and advances. The runner is shell-only, so this
// is NOT a parity spec. It runs a copy of the runner over fixture version
// folders, with a temporary HOME and harness directory.

describe('arcanum/migrations global pointers', () => {
  let world;

  beforeEach(async () => {
    world = await MigrationRunnerWorld.create();
  });

  afterEach(async () => {
    await world.destroy();
  });

  describe('with a harness folder', () => {
    beforeEach(async () => {
      await world.write(world.harnessFile, {});
    });

    it('advances only the harness pointer for a harness entry', async () => {
      await world.addVersion('1.0.0', [{}]);

      await world.applyAll();

      expect(await world.pointer(world.harnessFile)).toBe('1.0.0');
      expect(await world.exists(world.sharedFile)).toBeFalse();
    });

    it('advances only the shared pointer for a shared entry', async () => {
      await world.addVersion('1.0.0', [{ origin: 'shared' }]);

      await world.applyAll();

      expect(await world.pointer(world.sharedFile)).toBe('1.0.0');
      expect(await world.pointer(world.harnessFile)).toBeNull();
    });

    it('satisfies each entry by its own pointer', async () => {
      await world.addVersion('1.0.0', [{ id: '001' }, { id: '002', origin: 'shared' }]);
      await world.write(world.harnessFile, { migrations: { version: '1.0.0' } });

      await world.applyAll();

      expect(await world.runs()).toEqual(['1.0.0/002']);
      expect(await world.pointer(world.sharedFile)).toBe('1.0.0');
    });

    it('does not print SHARED= without a shared entry', async () => {
      await world.addVersion('1.0.0', [{}]);
      await world.write(world.sharedFile, { migrations: { version: '5.0.0' } });

      expect(await world.check()).toEqual([
        'CURRENT=0.0.0', 'LOCAL=0.0.0', 'GLOBAL=0.0.0', 'PENDING=1.0.0'
      ]);
    });

    it('prints SHARED= after GLOBAL= with a shared entry', async () => {
      await world.addVersion('1.0.0', [{ origin: 'shared' }]);
      await world.write(world.harnessFile, { migrations: { version: '3.0.0' } });

      expect(await world.check()).toEqual([
        'CURRENT=0.0.0', 'LOCAL=0.0.0', 'GLOBAL=3.0.0', 'SHARED=0.0.0', 'PENDING=1.0.0'
      ]);
    });

    it('prints SHARED= in the no-TTY fallback', async () => {
      await world.addVersion('1.0.0', [{ origin: 'shared' }]);

      const { stdout, code } = await world.run('run.sh');

      expect(code).toBe(4);
      expect(stdout).toBe(
        'FALLBACK=chat\nCURRENT=0.0.0\nLOCAL=0.0.0\nGLOBAL=0.0.0\nSHARED=0.0.0\nPENDING=1.0.0\n'
      );
    });

    it('names the shared version when up to date', async () => {
      await world.addVersion('1.0.0', [{ origin: 'shared' }]);
      await world.write(world.sharedFile, { migrations: { version: '1.0.0' } });

      const { stdout, code } = await world.applyAll();

      expect(code).toBe(0);
      expect(stdout).toBe(
        'Up to date (repo version 0.0.0, local version 0.0.0, global version 0.0.0, shared version 1.0.0).\n'
      );
    });

    it('reads a malformed pointer file as no version', async () => {
      await world.addVersion('1.0.0', [{}]);
      await world.write(world.harnessFile, 'not json');

      expect(await world.check()).toContain('GLOBAL=0.0.0');
    });

    it('never lists a folder that is not a version', async () => {
      await world.addVersion('unreleased', [{}]);

      expect(await world.check()).toContain('STATUS=up_to_date');
    });
  });

  describe('without a harness folder', () => {
    beforeEach(async () => {
      await world.addVersion('1.0.0', [{}]);
    });

    it('advances the shared pointer for a harness entry and creates no harness folder', async () => {
      await world.applyAll();

      expect(await world.pointer(world.sharedFile)).toBe('1.0.0');
      expect(await world.exists(world.harnessDir)).toBeFalse();
    });

    it('reports the shared pointer as GLOBAL=', async () => {
      await world.write(world.sharedFile, { migrations: { version: '1.0.0' } });

      expect(await world.check()).toEqual([
        'CURRENT=0.0.0', 'LOCAL=0.0.0', 'GLOBAL=1.0.0', 'STATUS=up_to_date'
      ]);
    });

    it('treats a harness location that is not a directory as absent', async () => {
      await world.write(world.harnessDir, 'a file');

      await world.applyAll();

      expect(await world.pointer(world.sharedFile)).toBe('1.0.0');
    });

    it('runs harness entries again once the folder appears', async () => {
      await world.applyAll();
      await world.write(world.harnessFile, {});

      await world.applyAll();

      expect(await world.runs()).toEqual(['1.0.0/001', '1.0.0/001']);
      expect(await world.pointer(world.harnessFile)).toBe('1.0.0');
    });

    it('keeps the decision for the whole run when an entry creates the folder', async () => {
      await world.addVersion('1.0.0', [{ body: `mkdir -p '${world.harnessDir}'` }]);
      await world.addVersion('2.0.0', [{}]);

      await world.applyAll();

      expect(await world.pointer(world.sharedFile)).toBe('2.0.0');
      expect(await world.pointer(world.harnessFile)).toBeNull();
    });

    it('decides afresh even when the variable is inherited', async () => {
      await world.applyAll({ ARCANUM_MIGRATIONS_HARNESS_FOLDER: 'present' });

      expect(await world.pointer(world.sharedFile)).toBe('1.0.0');
      expect(await world.exists(world.harnessDir)).toBeFalse();
    });
  });

  describe('with HOME and CLAUDE_CONFIG_DIR unset', () => {
    const env = { HOME: undefined, CLAUDE_CONFIG_DIR: undefined };

    it('fails a pending global entry and advances no global pointer', async () => {
      await world.addVersion('1.0.0', [{ id: '001' }, { id: '002', origin: 'shared' }]);

      const { stderr } = await world.applyAll(env);

      expect(stderr).toContain('cannot resolve the global config location');
      expect(await world.runs()).toEqual([]);
      expect(await world.exists(world.sharedFile)).toBeFalse();
      expect(await world.exists(world.harnessFile)).toBeFalse();
    });
  });

  describe('with only HOME unset', () => {
    it('fails a shared entry but runs a harness one', async () => {
      await world.write(world.harnessFile, {});
      await world.addVersion('1.0.0', [{ id: '001' }, { id: '002', origin: 'shared' }]);

      const { stderr } = await world.applyAll({ HOME: undefined });

      expect(stderr).toContain('"global"-scoped entry 002');
      expect(await world.runs()).toEqual(['1.0.0/001']);
      expect(await world.pointer(path.join(world.harnessDir, 'arcanum-config.json'))).toBe('1.0.0');
    });
  });
});
