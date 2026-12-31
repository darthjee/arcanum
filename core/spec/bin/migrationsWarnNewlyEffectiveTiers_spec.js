import { readFile } from 'node:fs/promises';
import path from 'node:path';
import {
  GLOBAL_SCRIPT,
  LOCAL_SCRIPT,
  warnNewlyEffectiveTiersFixture
} from '../support/factories/warnNewlyEffectiveTiersFixture.js';

// Contract spec for the two pending warn-only migrations of issue #907:
// `002` (global scope) warns about values in the global config file for
// keys newly readable from the global tier, `003` (local scope) about a
// local `auto-fix-all.ignored_check_patterns` that now overrides the
// repo value. Neither writes any file; both always exit 0 and print
// their warnings to stdout (the migrations runner discards stderr on
// success). This file covers the manifest and `config`; each script's
// `run` has its own spec.
// NOT a parity spec: the migration scripts have no native counterpart.

const MANIFEST = path.join(path.dirname(GLOBAL_SCRIPT), 'migrations.json');

describe('newly effective tiers warn-only migrations', () => {
  const world = warnNewlyEffectiveTiersFixture();

  describe('migrations.json', () => {
    let manifest;

    beforeEach(async () => {
      manifest = JSON.parse(await readFile(MANIFEST, 'utf8'));
    });

    it('declares 002 as a skippable global-scoped script', () => {
      expect(manifest.find((item) => item.id === '002')).toEqual({
        id: '002', type: 'script', file: '002.sh', skippable: true, applies_to: 'global'
      });
    });

    it('declares 003 as a skippable local-scoped script', () => {
      expect(manifest.find((item) => item.id === '003')).toEqual({
        id: '003', type: 'script', file: '003.sh', skippable: true, applies_to: 'local'
      });
    });
  });

  [GLOBAL_SCRIPT, LOCAL_SCRIPT].forEach((script) => {
    describe(`${path.basename(script)} config`, () => {
      it('prints {"skippable": true}', async () => {
        const result = await world.runMigration(script, 'config');

        expect(result.code).toEqual(0);
        expect(result.stdout).toEqual('{"skippable": true}\n');
      });
    });
  });
});
