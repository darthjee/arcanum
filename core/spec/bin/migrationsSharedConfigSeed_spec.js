import path from 'node:path';
import { MigrationRunnerWorld } from '../support/factories/migrationRunnerWorld.js';
import { REPO_ROOT } from '../support/utils/runCommand.js';

// Contract spec for the no-op seed migration of the release that first
// reads the shared global config file (issue #1124): running it only
// advances a global pointer. The path is one full string literal so
// `scripts/bump-version.sh` can rewrite it on release. NOT a parity spec.

const SCRIPT = path.join(REPO_ROOT, 'arcanum/migrations/repos/2.9.0/001.sh');

describe('shared global config seed migration', () => {
  let world;

  beforeEach(async () => {
    world = await MigrationRunnerWorld.create();
    await world.addShippedEntry('1.0.0', SCRIPT);
  });

  afterEach(async () => {
    await world.destroy();
  });

  it('only advances the harness pointer of an existing harness file', async () => {
    await world.write(world.harnessFile, { demo: { key: 1 } });

    const { code } = await world.applyAll();

    expect(code).toBe(0);
    expect(JSON.parse(await world.read(world.harnessFile))).toEqual({
      demo: { key: 1 }, migrations: { version: '1.0.0' }
    });
    expect(await world.exists(world.sharedFile)).toBeFalse();
  });

  it('only advances the shared pointer without a harness folder', async () => {
    await world.applyAll();

    expect(JSON.parse(await world.read(world.sharedFile))).toEqual({
      migrations: { version: '1.0.0' }
    });
    expect(await world.exists(world.harnessDir)).toBeFalse();
  });
});
