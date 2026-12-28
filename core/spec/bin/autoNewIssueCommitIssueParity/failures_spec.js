import path from 'node:path';
import {
  commitParitySetup, createIssueFile, ID, MODEL_EMAIL, MODEL_NAME
} from '../../support/factories/commitParitySetup.js';
import {
  itFailsOnMissingArgumentIdentically, itRefusesDetachedHeadIdentically
} from '../../support/sharedExamples/commitParitySharedExamples.js';
import { expectParity, REPO_ROOT } from '../../support/utils/runCommand.js';

// Hard failure parity for the "auto-new-issue-commit-issue" migrated entrypoint —
// see `support/factories/commitParitySetup.js`.

const SHELL_SCRIPT = path.join(REPO_ROOT, 'auto-new-issue', 'scripts', 'commit_issue_shell.sh');
const COMMAND = 'auto-new-issue-commit-issue';
const TITLE = 'auto-new-issue-commit-issue parity (shell vs. native)';

/**
 * @param {string} seeded - the seeded path to commit.
 * @returns {string[]} the arguments after `<repo_path>`.
 */
const args = (seeded) => [seeded, ID, MODEL_NAME, MODEL_EMAIL];

describe(`${TITLE} file_path does not exist on disk (hard failure)`, () => {
  const { runBoth, withRepoPair } = commitParitySetup({ shellScript: SHELL_SCRIPT, command: COMMAND });
  const missing = async (repoPath) => path.join(repoPath, 'docs', 'agents', 'issues', 'does-not-exist.md');

  it('matches shell exit code and stderr-driven stdout emptiness', async () => {
    await withRepoPair(missing, async ({ shellRepo, nativeRepo, shellSeed, nativeSeed }) => {
      const { shell, native } = await runBoth(
        shellRepo.repoPath, nativeRepo.repoPath, args(shellSeed), args(nativeSeed)
      );

      expectParity(shell, native);
      expect(shell.code).not.toEqual(0);
      expect(shell.stdout).toEqual('');
    });
  });
});

itRefusesDetachedHeadIdentically({
  title: TITLE,
  shellScript: SHELL_SCRIPT,
  command: COMMAND,
  seed: createIssueFile,
  args
});

itFailsOnMissingArgumentIdentically({
  title: TITLE,
  shellScript: SHELL_SCRIPT,
  command: COMMAND,
  args: ['some-file-path', ID, MODEL_NAME, ''],
  tempPrefix: 'arcanum-core-ancci-parity-'
});
