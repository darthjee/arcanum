import path from 'node:path';
import {
  commitParitySetup, ID, lastCommitLogs, MODEL_EMAIL, MODEL_NAME, normalizeCommitHash, stageChange
} from '../../support/factories/commitParitySetup.js';
import { itOmitsModelCoauthorIdentically } from '../../support/sharedExamples/commitParitySharedExamples.js';
import { REPO_ROOT } from '../../support/utils/runCommand.js';

// Commit message parity for the "auto-fix-issue-commit-change" migrated
// entrypoint — see `support/factories/commitParitySetup.js`.

const SHELL_SCRIPT = path.join(REPO_ROOT, 'auto-fix-issue', 'scripts', 'commit_change_shell.sh');
const COMMAND = 'auto-fix-issue-commit-change';
const TITLE = 'auto-fix-issue-commit-change parity (shell vs. native)';

const AGENT = 'backend';
const ARGS = ['fix', 'core', ID, 'fix the thing', AGENT, MODEL_NAME, MODEL_EMAIL];

/**
 * Stage a change on both sides, run both and assert they succeeded
 * identically, producing the same commit message.
 * @param {{withRepoPair: Function, runBoth: Function}} setup - see `commitParitySetup`.
 * @param {string[]} args - the arguments after `<repo_path>`.
 * @param {Function} check - `({ shell, shellLog }) => void`, further assertions.
 * @returns {Promise<void>} resolves once checked.
 */
async function expectSameCommit({ withRepoPair, runBoth }, args, check) {
  await withRepoPair(stageChange, async ({ shellRepo, nativeRepo }) => {
    const { shell, native } = await runBoth(shellRepo.repoPath, nativeRepo.repoPath, args);

    expect(normalizeCommitHash(native.stdout)).toEqual(normalizeCommitHash(shell.stdout));
    expect(native.code).toEqual(shell.code);
    expect(shell.code).toEqual(0);

    const [shellLog, nativeLog] = await lastCommitLogs(shellRepo, nativeRepo);

    expect(nativeLog).toEqual(shellLog);
    check({ shell, shellLog });
  });
}

describe(`${TITLE} happy path with body and comment_url both present`, () => {
  const setup = commitParitySetup({ shellScript: SHELL_SCRIPT, command: COMMAND });

  it('matches shell exit code and stdout, and produces the same commit message', async () => {
    const args = [...ARGS, 'the body text', 'https://example.com/pr/1#c1'];

    await expectSameCommit(setup, args, ({ shell, shellLog }) => {
      expect(shell.stdout).toContain('fix(core): fix the thing (issue #999)');
      expect(shellLog).toContain('the body text');
      expect(shellLog).toContain('Addresses-Comment: https://example.com/pr/1#c1');
    });
  });
});

describe(`${TITLE} happy path with body and comment_url both absent`, () => {
  const setup = commitParitySetup({ shellScript: SHELL_SCRIPT, command: COMMAND });

  it('matches shell exit code and stdout, and produces the same commit message', async () => {
    await expectSameCommit(setup, ARGS, ({ shellLog }) => {
      expect(shellLog).not.toContain('Addresses-Comment:');
    });
  });
});

itOmitsModelCoauthorIdentically({
  title: TITLE,
  shellScript: SHELL_SCRIPT,
  command: COMMAND,
  seed: stageChange,
  args: () => ARGS,
  agentName: AGENT
});
