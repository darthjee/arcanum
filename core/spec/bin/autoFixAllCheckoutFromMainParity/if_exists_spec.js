import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import {
  buildRepoPair,
  runPair,
  seedConflictingBranch,
  seedExistingLocalBranch,
  seedRemoteOnlyBranch
} from '../../support/factories/autoFixAllCheckoutFromMainParitySetup.js';

const execFileAsync = promisify(execFile);

/**
 * @param {object} repo - a fixture repo.
 * @returns {Promise<string>} its checked-out branch.
 */
const head = async (repo) => (
  await execFileAsync('git', ['rev-parse', '--abbrev-ref', 'HEAD'], { cwd: repo.repoPath })
).stdout.trim();

// Parity test for `checkout_from_main.sh --if-exists` (issue #997): with
// the flag, a branch that exists neither locally nor on origin gives
// `BRANCH=issue-<id>` / `STATUS=absent` (exit 0) and nothing is checked
// out; an existing branch is handled exactly as without the flag. Runs
// auto-fix-all/scripts/checkout_from_main_shell.sh and `core/bin/arcanum
// auto-fix-all-checkout-from-main` against identically-seeded fixture
// repos, asserting byte-identical stdout and exit code.
describe('auto-fix-all-checkout-from-main parity (shell vs. native) — --if-exists', () => {
  let shellRepo;
  let nativeRepo;

  afterEach(async () => {
    await shellRepo.cleanup();
    await nativeRepo.cleanup();
  });

  describe('an absent branch', () => {
    it('matches shell output byte-for-byte, STATUS=absent with nothing checked out', async () => {
      ({ shellRepo, nativeRepo } = await buildRepoPair());

      const { shell, native } = await runPair('42', shellRepo, nativeRepo, '--if-exists');

      expect(native.stdout).toEqual(shell.stdout);
      expect(native.code).toEqual(shell.code);
      expect(shell.code).toEqual(0);
      expect(shell.stdout).toEqual('BRANCH=issue-42\nSTATUS=absent\n');
      expect(await head(shellRepo)).toEqual('main');
      expect(await head(nativeRepo)).toEqual('main');
    });
  });

  describe('a local-only branch', () => {
    it('matches shell output byte-for-byte, STATUS=ok on the branch', async () => {
      ({ shellRepo, nativeRepo } = await buildRepoPair(seedExistingLocalBranch, '42'));

      const { shell, native } = await runPair('42', shellRepo, nativeRepo, '--if-exists');

      expect(native.stdout).toEqual(shell.stdout);
      expect(native.code).toEqual(shell.code);
      expect(shell.code).toEqual(0);
      expect(shell.stdout).toEqual('BRANCH=issue-42\nSTATUS=ok\n');
      expect(await head(nativeRepo)).toEqual('issue-42');
    });
  });

  describe('a remote-only branch', () => {
    it('matches shell output byte-for-byte, STATUS=ok on the branch', async () => {
      ({ shellRepo, nativeRepo } = await buildRepoPair(seedRemoteOnlyBranch, '77'));

      const { shell, native } = await runPair('77', shellRepo, nativeRepo, '--if-exists');

      expect(native.stdout).toEqual(shell.stdout);
      expect(native.code).toEqual(shell.code);
      expect(shell.code).toEqual(0);
      expect(shell.stdout).toContain('BRANCH=issue-77\nSTATUS=ok\n');
      expect(await head(nativeRepo)).toEqual('issue-77');
    });
  });

  describe('an existing branch that conflicts with origin/main', () => {
    it('matches shell output byte-for-byte, STATUS=conflict with exit 2', async () => {
      ({ shellRepo, nativeRepo } = await buildRepoPair(seedConflictingBranch, '99'));

      const { shell, native } = await runPair('99', shellRepo, nativeRepo, '--if-exists');

      expect(native.stdout).toEqual(shell.stdout);
      expect(native.code).toEqual(shell.code);
      expect(shell.code).toEqual(2);
      expect(shell.stdout).toContain('BRANCH=issue-99\nSTATUS=conflict\n');
    });
  });
});
