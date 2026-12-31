import { VersionSkewError } from '../../lib/exitCodes.js';
import {
  checkWriteSkew, compareVersions, mayBeOlderInstall, pendingText, pointerOf, readWarning, seedRelease,
  sharedSkew, skewStatus, tierSkew
} from '../../lib/skew.js';

describe('skew', () => {
  const migrationVersions = { repo: ['2.0.0', '2.3.0'], local: ['1.0.0', '2.1.0', '2.4.0'], global: [] };
  const options = { cliVersion: '2.4.0', migrationVersions };

  describe('compareVersions', () => {
    it('compares numerically', () => {
      expect(compareVersions('0.9.3', '0.13.0')).toBeLessThan(0);
      expect(compareVersions('2.4.0', '2.4.0')).toBe(0);
      expect(compareVersions('3.0.0', '2.9.9')).toBeGreaterThan(0);
    });

    it('follows the semver.org precedence chain', () => {
      const chain = [
        '1.0.0-alpha', '1.0.0-alpha.1', '1.0.0-alpha.beta', '1.0.0-beta',
        '1.0.0-beta.2', '1.0.0-beta.11', '1.0.0-rc.1', '1.0.0'
      ];

      chain.slice(1).forEach((version, index) => {
        expect(compareVersions(chain[index], version)).toBeLessThan(0);
        expect(compareVersions(version, chain[index])).toBeGreaterThan(0);
      });
    });

    it('ranks a prerelease below its release', () => {
      expect(compareVersions('2.3.0-rc.1', '2.3.0')).toBeLessThan(0);
      expect(compareVersions('2.3.0', '2.3.0-rc.1')).toBeGreaterThan(0);
      expect(compareVersions('2.3.0-rc.1', '2.2.9')).toBeGreaterThan(0);
    });

    it('treats equal prereleases as equal', () => {
      expect(compareVersions('2.3.0-rc.1', '2.3.0-rc.1')).toBe(0);
    });

    it('pads a short version with zeros', () => {
      expect(compareVersions('2', '2.0.0')).toBe(0);
      expect(compareVersions('2.1', '2.0.9')).toBeGreaterThan(0);
    });

    it('ignores build metadata', () => {
      expect(compareVersions('2.3.0+build.5', '2.3.0')).toBe(0);
      expect(compareVersions('2.3.0-rc.1+abc', '2.3.0-rc.1+def')).toBe(0);
    });
  });

  describe('pointerOf', () => {
    it('reads .version for the repo tier', () => {
      expect(pointerOf('repo', { version: '2.3.0' })).toEqual({ version: '2.3.0', present: true });
    });

    it('reads .migrations.version for the local and global tiers', () => {
      expect(pointerOf('local', { migrations: { version: '2.1.0' } })).toEqual({ version: '2.1.0', present: true });
      expect(pointerOf('global', { version: '9.9.9' })).toEqual({ version: '0.0.0', present: false });
    });

    it('counts a missing pointer as 0.0.0', () => {
      expect(pointerOf('repo', {})).toEqual({ version: '0.0.0', present: false });
      expect(pointerOf('local', { migrations: 'x' })).toEqual({ version: '0.0.0', present: false });
    });
  });

  describe('skewStatus', () => {
    it('never counts a missing pointer as ahead of a prerelease CLI', () => {
      expect(skewStatus('0.0.0', { scope: 'repo', cliVersion: '0.0.0-dev', migrationVersions: {} }))
        .toEqual({ status: 'up_to_date', pending: 0 });
    });

    it('is ahead when a released pointer is above a prerelease CLI', () => {
      expect(skewStatus('2.3.0', { scope: 'repo', cliVersion: '2.3.0-rc.1', migrationVersions }))
        .toEqual({ status: 'ahead', pending: 0 });
    });

    it('is ahead when the pointer is newer than the CLI', () => {
      expect(skewStatus('2.5.0', { scope: 'repo', ...options })).toEqual({ status: 'ahead', pending: 0 });
    });

    it('counts the scope\'s pending migrations when behind', () => {
      expect(skewStatus('0.0.0', { scope: 'local', ...options })).toEqual({ status: 'behind', pending: 3 });
      expect(skewStatus('2.1.0', { scope: 'local', ...options })).toEqual({ status: 'behind', pending: 1 });
    });

    it('is up to date when behind with nothing pending in its scope', () => {
      expect(skewStatus('2.3.0', { scope: 'repo', ...options })).toEqual({ status: 'up_to_date', pending: 0 });
      expect(skewStatus('0.0.0', { scope: 'global', ...options })).toEqual({ status: 'up_to_date', pending: 0 });
    });

    it('is up to date when equal', () => {
      expect(skewStatus('2.4.0', { scope: 'local', ...options })).toEqual({ status: 'up_to_date', pending: 0 });
    });

    it('ignores migrations newer than the CLI', () => {
      expect(skewStatus('2.3.0', { scope: 'repo', cliVersion: '2.3.5', migrationVersions: { repo: ['2.4.0'] } }))
        .toEqual({ status: 'up_to_date', pending: 0 });
    });
  });

  describe('tierSkew', () => {
    it('is null for a malformed file', () => {
      expect(tierSkew('repo', { state: 'invalid_json', data: {} }, options)).toBeNull();
    });

    it('combines the pointer and the status', () => {
      expect(tierSkew('repo', { state: 'ok', data: { version: '2.0.0' } }, options)).toEqual({
        version: '2.0.0', present: true, status: 'behind', pending: 1
      });
    });
  });

  describe('pendingText', () => {
    it('pluralizes', () => {
      expect(pendingText(1)).toBe('1 pending migration');
      expect(pendingText(3)).toBe('3 pending migrations');
    });
  });

  describe('readWarning', () => {
    it('warns on a tier ahead', () => {
      expect(readWarning('repo', { version: '2.5.0', status: 'ahead' }, '2.4.0'))
        .toBe('repo config is at 2.5.0, newer than this CLI (2.4.0); keys may have moved, run npm i -g arcanum-cli@latest');
    });

    it('warns on a tier behind with pending migrations', () => {
      expect(readWarning('local', { version: '0.0.0', status: 'behind', pending: 3 }, '2.4.0'))
        .toBe('local config is at 0.0.0 with 3 pending migrations; run /arcanum-migrate');
    });

    it('is silent when up to date or malformed', () => {
      expect(readWarning('repo', { version: '2.4.0', status: 'up_to_date', pending: 0 }, '2.4.0')).toBeNull();
      expect(readWarning('repo', null, '2.4.0')).toBeNull();
    });
  });

  describe('checkWriteSkew', () => {
    it('refuses a write to a tier ahead with exit 5', () => {
      expect(() => checkWriteSkew('repo', { version: '2.5.0', status: 'ahead' }, { cliVersion: '2.4.0', force: false }))
        .toThrowMatching((error) => error instanceof VersionSkewError &&
          error.message === 'repo config is at 2.5.0, newer than this CLI (2.4.0)' &&
          error.hint === 'npm i -g arcanum-cli@latest, or pass --force');
    });

    it('lets --force bypass it, reporting the bypass', () => {
      expect(checkWriteSkew('repo', { version: '2.5.0', status: 'ahead' }, { cliVersion: '2.4.0', force: true })).toBeTrue();
    });

    it('allows a tier behind or malformed without a bypass', () => {
      expect(checkWriteSkew('repo', { status: 'behind' }, { cliVersion: '2.4.0', force: true })).toBeFalse();
      expect(checkWriteSkew('repo', null, { cliVersion: '2.4.0', force: false })).toBeFalse();
    });
  });

  describe('sharedSkew', () => {
    const versions = { global: ['2.1.0', '2.2.0'], shared: ['2.3.0'] };
    const skewOf = (read, harnessFolder) => sharedSkew(read, { cliVersion: '2.4.0', migrationVersions: versions, harnessFolder });
    const ok = (version) => ({ state: 'ok', data: version === undefined ? {} : { migrations: { version } } });

    it('has no skew for a missing or malformed file', () => {
      for (const harnessFolder of [true, false]) {
        expect(skewOf({ state: 'missing', data: {} }, harnessFolder)).toBeNull();
        expect(skewOf({ state: 'invalid_json', data: {} }, harnessFolder)).toBeNull();
      }
    });

    it('counts only shared entries for a file without a pointer, with a harness folder', () => {
      expect(skewOf(ok(), true)).toEqual({ version: '0.0.0', present: false, status: 'behind', pending: 1 });
      expect(sharedSkew(ok(), { cliVersion: '2.4.0', migrationVersions: { global: ['2.1.0'] }, harnessFolder: true }))
        .toEqual({ version: '0.0.0', present: false, status: 'up_to_date', pending: 0 });
    });

    it('counts every global entry without a harness folder', () => {
      expect(skewOf(ok(), false)).toEqual({ version: '0.0.0', present: false, status: 'behind', pending: 3 });
      expect(skewOf(ok('2.1.0'), false).pending).toBe(2);
      expect(skewOf(ok('2.1.0'), true).pending).toBe(1);
    });

    it('counts a version listed as both global and shared once', () => {
      const both = { global: ['2.3.0'], shared: ['2.3.0'] };

      expect(sharedSkew(ok(), { cliVersion: '2.4.0', migrationVersions: both, harnessFolder: false }).pending).toBe(1);
    });

    it('is ahead of the CLI with or without a harness folder', () => {
      for (const harnessFolder of [true, false]) {
        expect(skewOf(ok('3.0.0'), harnessFolder)).toEqual({ version: '3.0.0', present: true, status: 'ahead', pending: 0 });
      }
    });
  });

  describe('seedRelease', () => {
    it('is the first global release after the last one unaware of the shared file', () => {
      expect(seedRelease({ global: ['2.0.0', '2.8.0', '2.9.0', '3.0.0'] })).toBe('2.9.0');
    });

    it('is undefined until released', () => {
      expect(seedRelease({ global: ['2.8.0'], shared: ['2.9.0'] })).toBeUndefined();
      expect(seedRelease({})).toBeUndefined();
    });
  });

  describe('mayBeOlderInstall', () => {
    const versions = { global: ['2.9.0'] };
    const at = (version) => ({ state: 'ok', data: { migrations: { version } } });

    it('holds for a harness file behind the seed release, or without a pointer', () => {
      expect(mayBeOlderInstall(at('2.8.0'), versions)).toBeTrue();
      expect(mayBeOlderInstall({ state: 'ok', data: {} }, versions)).toBeTrue();
    });

    it('does not hold from the seed release on', () => {
      expect(mayBeOlderInstall(at('2.9.0'), versions)).toBeFalse();
      expect(mayBeOlderInstall(at('3.0.0'), versions)).toBeFalse();
    });

    it('tells nothing for a missing or malformed harness file, or an unreleased seed', () => {
      expect(mayBeOlderInstall({ state: 'missing', data: {} }, versions)).toBeFalse();
      expect(mayBeOlderInstall({ state: 'invalid_json', data: {} }, versions)).toBeFalse();
      expect(mayBeOlderInstall(at('2.8.0'), { global: [] })).toBeFalse();
    });
  });
});
