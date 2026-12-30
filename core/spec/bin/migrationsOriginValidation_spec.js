import { MigrationRunnerWorld } from '../support/factories/migrationRunnerWorld.js';

// Contract spec for the manifest's "origin" field (issue #1124): it is
// "harness" or "shared", valid only with "applies_to": "global". NOT a
// parity spec: the runner is shell-only.

const CASES = {
  'an unknown value': { origin: 'elsewhere' },
  'a repo-scoped entry': { origin: 'shared', appliesTo: 'repo' },
  'a local-scoped entry': { origin: 'harness', appliesTo: 'local' }
};

const ERROR = 'invalid "origin" in entry 001 — it must be "harness" or "shared", with "applies_to": "global".';

describe('arcanum/migrations manifest origin validation', () => {
  let world;

  beforeEach(async () => {
    world = await MigrationRunnerWorld.create();
  });

  afterEach(async () => {
    await world.destroy();
  });

  Object.entries(CASES).forEach(([name, entry]) => {
    describe(`with ${name}`, () => {
      beforeEach(async () => {
        await world.addVersion('1.0.0', [entry]);
      });

      it('makes run.sh exit 1 without running anything', async () => {
        const { stderr, stdout, code } = await world.applyAll();

        expect(code).toBe(1);
        expect(stdout).toBe('');
        expect(stderr).toContain(ERROR);
        expect(await world.runs()).toEqual([]);
      });

      it('makes update_per_version.sh exit 2', async () => {
        const { stderr, code } = await world.run('update_per_version.sh', ['1.0.0', '--no-confirm']);

        expect(code).toBe(2);
        expect(stderr).toContain(ERROR);
      });

      it('makes select_version.sh exit 2', async () => {
        const { stderr, code } = await world.run('select_version.sh');

        expect(code).toBe(2);
        expect(stderr).toContain(ERROR);
      });
    });
  });

  it('accepts an explicit harness origin on a global entry', async () => {
    await world.addVersion('1.0.0', [{ origin: 'harness' }]);

    expect((await world.applyAll()).code).toBe(0);
  });
});
