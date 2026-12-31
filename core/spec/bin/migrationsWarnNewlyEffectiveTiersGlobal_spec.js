import { readFile } from 'node:fs/promises';
import {
  GLOBAL_SCRIPT,
  warnNewlyEffectiveTiersFixture,
  writeRaw
} from '../support/factories/warnNewlyEffectiveTiersFixture.js';

// Contract spec for the warn-only global-scope migration `002` of issue
// #907 (see migrationsWarnNewlyEffectiveTiers_spec.js).

const GLOBAL_KEYS = [
  'git.safe_branch',
  'auto-fix-all.clear_context',
  'auto-fix-all.finish_on_empty_queue',
  'monitor-issues.clear_context'
];

/**
 * @param {string} key - the dot-separated key.
 * @param {string} value - the compact JSON value.
 * @param {string} file - the global config file.
 * @returns {string} the expected `002` warning line.
 */
function globalWarning(key, value, file) {
  return `Warning: ${key} = ${value} in ${file} now takes effect (arcanum reads it from the global tier). `
    + `Remove it with: arcanum config unset ${key} --global\n`;
}

describe('newly effective tiers warn-only migrations (002 global)', () => {
  const world = warnNewlyEffectiveTiersFixture();

  describe('002 run (global tier)', () => {
    /**
     * @returns {Promise<{stdout: string, stderr: string, code: number}>} the result.
     */
    function run() {
      return world.runMigration(GLOBAL_SCRIPT, 'run');
    }

    GLOBAL_KEYS.forEach((key) => {
      it(`warns about a global ${key}`, async () => {
        const [namespace, name] = key.split('.');

        await writeRaw(world.globalFile, JSON.stringify({ [namespace]: { [name]: true } }));

        const result = await run();

        expect(result.code).toEqual(0);
        expect(result.stdout).toEqual(globalWarning(key, 'true', world.globalFile));
      });
    });

    it('warns once per present key, in order, with compact values, counting false as present', async () => {
      await writeRaw(world.globalFile, JSON.stringify({
        git: { safe_branch: 'develop' },
        'auto-fix-all': { clear_context: false, finish_on_empty_queue: null },
        'monitor-issues': { clear_context: { nested: [1, 2] } }
      }, null, 2));

      const result = await run();

      expect(result.code).toEqual(0);
      expect(result.stdout).toEqual(
        globalWarning('git.safe_branch', '"develop"', world.globalFile)
        + globalWarning('auto-fix-all.clear_context', 'false', world.globalFile)
        + globalWarning('monitor-issues.clear_context', '{"nested":[1,2]}', world.globalFile)
      );
    });

    it('prints nothing for null values', async () => {
      await writeRaw(world.globalFile, JSON.stringify({ git: { safe_branch: null }, 'auto-fix-all': null }));

      const result = await run();

      expect(result.code).toEqual(0);
      expect(result.stdout).toEqual('');
    });

    it('prints nothing when the global file is absent', async () => {
      const result = await run();

      expect(result.code).toEqual(0);
      expect(result.stdout).toEqual('');
    });

    it('prints nothing for an empty object', async () => {
      await writeRaw(world.globalFile, '{}');

      const result = await run();

      expect(result.code).toEqual(0);
      expect(result.stdout).toEqual('');
    });

    it('ignores keys whose tiers did not change', async () => {
      await writeRaw(world.globalFile, JSON.stringify({ 'auto-fix-all': { ignored_check_patterns: ['x'] } }));

      const result = await run();

      expect(result.code).toEqual(0);
      expect(result.stdout).toEqual('');
    });

    ['{not json', '[1, 2]'].forEach((content) => {
      it(`warns once and exits 0 for a malformed file (${content})`, async () => {
        await writeRaw(world.globalFile, content);

        const result = await run();

        expect(result.code).toEqual(0);
        expect(result.stdout).toEqual(
          `Warning: could not read ${world.globalFile} (not a valid JSON object); `
          + 'skipped checking it for values that now take effect in the global tier.\n'
        );
      });
    });

    it('leaves the global file byte-for-byte unchanged', async () => {
      const content = '{ "git": {"safe_branch": "develop"},\n  "other": 1 }\n';

      await writeRaw(world.globalFile, content);
      await run();

      expect(await readFile(world.globalFile, 'utf8')).toEqual(content);
    });
  });
});
