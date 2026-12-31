import { readFile } from 'node:fs/promises';
import path from 'node:path';
import {
  LOCAL_CONFIG,
  LOCAL_SCRIPT,
  REPO_CONFIG,
  warnNewlyEffectiveTiersFixture,
  writeRaw
} from '../support/factories/warnNewlyEffectiveTiersFixture.js';

// Contract spec for the warn-only local-scope migration `003` of issue
// #907 (see migrationsWarnNewlyEffectiveTiers_spec.js).

/**
 * @param {string} value - the compact JSON value.
 * @returns {string} the expected `003` warning line.
 */
function localWarning(value) {
  return `Warning: auto-fix-all.ignored_check_patterns = ${value} in ${LOCAL_CONFIG} now overrides the repo value `
    + '(arcanum reads it from the local tier). '
    + 'Remove it with: arcanum config unset auto-fix-all.ignored_check_patterns --local\n';
}

describe('newly effective tiers warn-only migrations (003 local)', () => {
  const world = warnNewlyEffectiveTiersFixture();

  describe('003 run (local tier)', () => {
    const localFile = () => path.join(world.repoPath, LOCAL_CONFIG);

    /**
     * @returns {Promise<{stdout: string, stderr: string, code: number}>} the result.
     */
    function run() {
      return world.runMigration(LOCAL_SCRIPT, 'run');
    }

    it('warns about a local ignored_check_patterns', async () => {
      await writeRaw(localFile(), JSON.stringify({ 'auto-fix-all': { ignored_check_patterns: ['^codacy', 'x'] } }));

      const result = await run();

      expect(result.code).toEqual(0);
      expect(result.stdout).toEqual(localWarning('["^codacy","x"]'));
    });

    it('counts false as present', async () => {
      await writeRaw(localFile(), JSON.stringify({ 'auto-fix-all': { ignored_check_patterns: false } }));

      const result = await run();

      expect(result.code).toEqual(0);
      expect(result.stdout).toEqual(localWarning('false'));
    });

    it('prints nothing for a null value', async () => {
      await writeRaw(localFile(), JSON.stringify({ 'auto-fix-all': { ignored_check_patterns: null } }));

      const result = await run();

      expect(result.code).toEqual(0);
      expect(result.stdout).toEqual('');
    });

    it('prints nothing when the local file is absent', async () => {
      const result = await run();

      expect(result.code).toEqual(0);
      expect(result.stdout).toEqual('');
    });

    it('prints nothing for an empty object', async () => {
      await writeRaw(localFile(), '{}');

      const result = await run();

      expect(result.code).toEqual(0);
      expect(result.stdout).toEqual('');
    });

    it('ignores ignored_check_patterns in the repo config', async () => {
      await writeRaw(
        path.join(world.repoPath, REPO_CONFIG),
        JSON.stringify({ 'auto-fix-all': { ignored_check_patterns: ['x'] } })
      );

      const result = await run();

      expect(result.code).toEqual(0);
      expect(result.stdout).toEqual('');
    });

    it('ignores the global file', async () => {
      await writeRaw(world.globalFile, JSON.stringify({ 'auto-fix-all': { ignored_check_patterns: ['x'] } }));

      const result = await run();

      expect(result.code).toEqual(0);
      expect(result.stdout).toEqual('');
    });

    it('warns once and exits 0 for a malformed file', async () => {
      await writeRaw(localFile(), '{not json');

      const result = await run();

      expect(result.code).toEqual(0);
      expect(result.stdout).toEqual(
        `Warning: could not read ${LOCAL_CONFIG} (not a valid JSON object); `
        + 'skipped checking it for values that now take effect in the local tier.\n'
      );
    });

    it('leaves the local file byte-for-byte unchanged', async () => {
      const content = '{ "auto-fix-all": {"ignored_check_patterns": ["x"]},\n  "other": 1 }\n';

      await writeRaw(localFile(), content);
      await run();

      expect(await readFile(localFile(), 'utf8')).toEqual(content);
    });
  });
});
