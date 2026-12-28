import path from 'node:path';
import {
  commitParitySetup, createIssueFile, ID, lastCommitLogs, MODEL_EMAIL, MODEL_NAME, normalizeCommitHash
} from '../../support/factories/commitParitySetup.js';
import { itOmitsModelCoauthorIdentically } from '../../support/sharedExamples/commitParitySharedExamples.js';
import { REPO_ROOT } from '../../support/utils/runCommand.js';

// Commit message parity for the "auto-new-issue-commit-issue" migrated entrypoint —
// see `support/factories/commitParitySetup.js`.

const SHELL_SCRIPT = path.join(REPO_ROOT, 'auto-new-issue', 'scripts', 'commit_issue_shell.sh');
const COMMAND = 'auto-new-issue-commit-issue';
const TITLE = 'auto-new-issue-commit-issue parity (shell vs. native)';

/**
 * @param {string} seeded - the seeded path to commit.
 * @returns {string[]} the arguments after `<repo_path>`.
 */
const args = (seeded) => [seeded, ID, MODEL_NAME, MODEL_EMAIL];

describe(`${TITLE} happy path`, () => {
  const { runBoth, withRepoPair } = commitParitySetup({ shellScript: SHELL_SCRIPT, command: COMMAND });

  it('matches shell exit code and stdout, and produces the same commit message', async () => {
    await withRepoPair(createIssueFile, async ({ shellRepo, nativeRepo, shellSeed, nativeSeed }) => {
      const { shell, native } = await runBoth(
        shellRepo.repoPath, nativeRepo.repoPath, args(shellSeed), args(nativeSeed)
      );

      expect(normalizeCommitHash(native.stdout)).toEqual(normalizeCommitHash(shell.stdout));
      expect(native.code).toEqual(shell.code);
      expect(shell.code).toEqual(0);
      expect(shell.stdout).toContain('docs(issue): add issue file (issue #999)');

      const [shellLog, nativeLog] = await lastCommitLogs(shellRepo, nativeRepo);

      expect(nativeLog).toEqual(shellLog);
      expect(shellLog).toContain('Co-Authored-By: Node Agent <node@example.com>');
      expect(shellLog).toContain('Co-Authored-By: architect agent <node@example.com>');
    });
  });
});

itOmitsModelCoauthorIdentically({
  title: TITLE,
  shellScript: SHELL_SCRIPT,
  command: COMMAND,
  seed: createIssueFile,
  args,
  agentName: 'architect'
});
