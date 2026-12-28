import { fakeConfigChain, fakeGitExecFileAsync } from '../../../../support/factories/commitCommandFixtures.js';
import {
  COMMIT_ISSUE, commitCommandRepoFixture, ID, MODEL_EMAIL, MODEL_NAME
} from '../../../../support/factories/commitCommandSetup.js';
import { itConcatenatesCommitAndPushOutput } from '../../../../support/sharedExamples/commitCommandSharedExamples.js';

// `AutoNewIssueCommitIssue` — see `support/factories/commitCommandSetup.js`.

describe('AutoNewIssueCommitIssue #run staging', () => {
  const state = commitCommandRepoFixture(COMMIT_ISSUE);

  it('stages file_path itself before building the commit message', async () => {
    const { repoPath, filePath } = state;
    const execFileAsync = fakeGitExecFileAsync();
    const configChain = fakeConfigChain({ agentEmail: undefined, omitModelCoauthor: false });
    const instance = new COMMIT_ISSUE.CommandClass({ repoPath }, { execFileAsync, configChain });

    await instance.run(filePath, ID, MODEL_NAME, MODEL_EMAIL);

    expect(execFileAsync).toHaveBeenCalledWith('git', ['add', filePath], { cwd: repoPath });

    const addIndex = execFileAsync.calls.all().findIndex((call) => call.args[1][0] === 'add');
    const commitIndex = execFileAsync.calls.all().findIndex((call) => call.args[1][0] === 'commit');

    expect(addIndex).toBeLessThan(commitIndex);
  });
});

itConcatenatesCommitAndPushOutput(COMMIT_ISSUE);
