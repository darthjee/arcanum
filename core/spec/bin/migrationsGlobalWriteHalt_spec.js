import { MigrationRunnerWorld } from '../support/factories/migrationRunnerWorld.js';

// Contract spec for the migration runner halting when a `script` entry's
// global write is skipped or refused (issue #1124), and for where those
// writes land. NOT a parity spec: the runner is shell-only.

const WRITE = 'global_config_write . demo key 1';

describe('arcanum/migrations global writes', () => {
  let world;

  beforeEach(async () => {
    world = await MigrationRunnerWorld.create();
    await world.write(world.harnessFile, {});
  });

  afterEach(async () => {
    await world.destroy();
  });

  /**
   * Define a `skippable` writing entry, followed by a later version.
   * @returns {Promise<void>} resolves once written.
   */
  async function addWritingVersions() {
    await world.addVersion('1.0.0', [{ skippable: true, body: WRITE }, { id: '002' }]);
    await world.addVersion('2.0.0', [{}]);
  }

  /**
   * Expect a halted run: only the first entry ran, the error was
   * recorded and no version folder after it was reached.
   * @param {{code: number}} result - the run's result.
   * @param {string} warning - part of the recorded writer warning.
   * @returns {Promise<void>} resolves once asserted.
   */
  async function expectHalt(result, warning) {
    const errors = JSON.parse(await world.read(world.errorsFile));

    expect(result.code).toBe(1);
    expect(await world.runs()).toEqual(['1.0.0/001']);
    expect(errors.length).toBe(1);
    expect(errors[0].message).toContain(warning);
    expect(errors[0].skippable).toBeTrue();
  }

  describe('when the write is skipped', () => {
    beforeEach(addWritingVersions);

    it('halts even a skippable entry and advances no pointer', async () => {
      const result = await world.applyAll({ HOME: undefined });

      await expectHalt(result, 'HOME is unset');
      expect(await world.pointer(world.harnessFile)).toBeNull();
    });

    it('halts apply --select too', async () => {
      const result = await world.run('run.sh', ['apply', '--select', '1.0.0'], { HOME: undefined });

      await expectHalt(result, 'HOME is unset');
    });

    it('retries the entry once the cause is fixed', async () => {
      await world.applyAll({ HOME: undefined });

      const { code } = await world.applyAll();

      expect(code).toBe(0);
      expect(await world.pointer(world.harnessFile)).toBe('2.0.0');
    });
  });

  describe('when the write is refused', () => {
    beforeEach(addWritingVersions);

    it('halts on a malformed shared file, leaving it untouched', async () => {
      await world.write(world.sharedFile, 'not json');

      const result = await world.applyAll();

      await expectHalt(result, 'is malformed');
      expect(await world.read(world.sharedFile)).toBe('not json');
      expect(await world.pointer(world.harnessFile)).toBeNull();
    });

    it('halts on a malformed harness file, leaving it untouched', async () => {
      await world.write(world.harnessFile, 'not json');

      const result = await world.applyAll();

      await expectHalt(result, 'is malformed');
      expect(await world.read(world.harnessFile)).toBe('not json');
      expect(await world.exists(world.sharedFile)).toBeFalse();
    });

    it('halts when the shared directory cannot be created', async () => {
      await world.write(`${world.home}/.arcanum`, 'a file');

      const result = await world.applyAll();

      await expectHalt(result, 'could not create');
      expect(await world.pointer(world.harnessFile)).toBeNull();
    });
  });

  describe('when there is nothing to change', () => {
    it('advances the pointer', async () => {
      await world.write(world.harnessFile, { demo: { key: 1 } });
      await world.addVersion('1.0.0', [{ body: WRITE }]);

      const { code } = await world.applyAll();

      expect(code).toBe(0);
      expect(await world.pointer(world.harnessFile)).toBe('1.0.0');
    });
  });

  describe('the target of a migration write', () => {
    it('is the shared file for a key the harness file does not define', async () => {
      await world.addVersion('1.0.0', [{ body: WRITE }]);

      await world.applyAll();

      expect(JSON.parse(await world.read(world.sharedFile)).demo).toEqual({ key: 1 });
      expect(await world.pointer(world.harnessFile)).toBe('1.0.0');
    });

    it('is not redirected by a shared origin alone', async () => {
      await world.write(world.harnessFile, { demo: { key: 0 } });
      await world.addVersion('1.0.0', [{ origin: 'shared', body: WRITE }]);

      await world.applyAll();

      expect(JSON.parse(await world.read(world.harnessFile)).demo).toEqual({ key: 1 });
      expect(JSON.parse(await world.read(world.sharedFile)).demo).toBeUndefined();
    });
  });
});
