import path from 'node:path';
import { fakeConfigChain, fakeGitExecFileAsync } from '../../../../support/factories/commitCommandFixtures.js';
import {
  COMMIT_ISSUE, commitCommandRepoFixture, ID, MODEL_EMAIL, MODEL_NAME
} from '../../../../support/factories/commitCommandSetup.js';
import {
  itRefusesDetachedHead, itValidatesArguments
} from '../../../../support/sharedExamples/commitCommandSharedExamples.js';

// `AutoNewIssueCommitIssue` — see `support/factories/commitCommandSetup.js`.

itValidatesArguments(COMMIT_ISSUE);

describe('AutoNewIssueCommitIssue #run file_path validation', () => {
  const state = commitCommandRepoFixture(COMMIT_ISSUE);

  it('throws when file_path does not exist on disk', async () => {
    const { repoPath } = state;
    const execFileAsync = fakeGitExecFileAsync();
    const configChain = fakeConfigChain({ omitModelCoauthor: false });
    const instance = new COMMIT_ISSUE.CommandClass({ repoPath }, { execFileAsync, configChain });
    const missingFilePath = path.join(repoPath, 'docs', 'agents', 'issues', 'does-not-exist.md');

    await expectAsync(instance.run(missingFilePath, ID, MODEL_NAME, MODEL_EMAIL)).toBeRejectedWithError(
      `Error: file not found: ${missingFilePath}`
    );
    expect(execFileAsync.calls.allArgs().map(([, gitArgs]) => gitArgs[0])).toEqual(['branch']);
  });

  it('throws when file_path points at a directory rather than a file', async () => {
    const { repoPath } = state;
    const execFileAsync = fakeGitExecFileAsync();
    const configChain = fakeConfigChain({ omitModelCoauthor: false });
    const instance = new COMMIT_ISSUE.CommandClass({ repoPath }, { execFileAsync, configChain });
    const dirPath = path.dirname(state.filePath);

    await expectAsync(instance.run(dirPath, ID, MODEL_NAME, MODEL_EMAIL)).toBeRejectedWithError(
      `Error: file not found: ${dirPath}`
    );
    expect(execFileAsync.calls.allArgs().map(([, gitArgs]) => gitArgs[0])).toEqual(['branch']);
  });
});

itRefusesDetachedHead(COMMIT_ISSUE, {
  title: 'refuses before checking file_path, staging, committing or pushing',
  args: ({ repoPath }) => [
    path.join(repoPath, 'docs', 'agents', 'issues', 'does-not-exist.md'), ID, MODEL_NAME, MODEL_EMAIL
  ]
});
