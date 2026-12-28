import path from 'node:path';
import {
  commitParitySetup, createPlanDir, ID, lastCommitLogs, MODEL_EMAIL, MODEL_NAME, normalizeCommitHash
} from '../../support/factories/commitParitySetup.js';
import { itOmitsModelCoauthorIdentically } from '../../support/sharedExamples/commitParitySharedExamples.js';
import { REPO_ROOT } from '../../support/utils/runCommand.js';

// Commit message parity for the "auto-plan-issue-commit-plan" migrated entrypoint —
// see `support/factories/commitParitySetup.js`.

const SHELL_SCRIPT = path.join(REPO_ROOT, 'auto-plan-issue', 'scripts', 'commit_plan_shell.sh');
const COMMAND = 'auto-plan-issue-commit-plan';
const TITLE = 'auto-plan-issue-commit-plan parity (shell vs. native)';

/**
 * @param {string} seeded - the seeded path to commit.
 * @returns {string[]} the arguments after `<repo_path>`.
 */
const args = (seeded) => [seeded, ID, MODEL_NAME, MODEL_EMAIL];

describe(`${TITLE} happy path`, () => {
  const { runBoth, withRepoPair } = commitParitySetup({ shellScript: SHELL_SCRIPT, command: COMMAND });

  it('matches shell exit code and stdout, and produces the same commit message', async () => {
    await withRepoPair(createPlanDir, async ({ shellRepo, nativeRepo, shellSeed, nativeSeed }) => {
      const { shell, native } = await runBoth(
        shellRepo.repoPath, nativeRepo.repoPath, args(shellSeed), args(nativeSeed)
      );

      expect(normalizeCommitHash(native.stdout)).toEqual(normalizeCommitHash(shell.stdout));
      expect(native.code).toEqual(shell.code);
      expect(shell.code).toEqual(0);
      expect(shell.stdout).toContain('docs(plan): add implementation plan (issue #999)');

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
  seed: createPlanDir,
  args,
  agentName: 'architect'
});
