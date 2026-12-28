import { fakeConfigChain, fakeGitExecFileAsync } from '../../../../support/factories/commitCommandFixtures.js';
import {
  COMMIT_PLAN, commitCommandRepoFixture, ID, MODEL_EMAIL, MODEL_NAME
} from '../../../../support/factories/commitCommandSetup.js';
import { itConcatenatesCommitAndPushOutput } from '../../../../support/sharedExamples/commitCommandSharedExamples.js';

// `AutoPlanIssueCommitPlan` — see `support/factories/commitCommandSetup.js`.

describe('AutoPlanIssueCommitPlan #run staging', () => {
  const state = commitCommandRepoFixture(COMMIT_PLAN);

  it('stages plan_dir itself before building the commit message', async () => {
    const { repoPath, dirPath } = state;
    const execFileAsync = fakeGitExecFileAsync();
    const configChain = fakeConfigChain({ agentEmail: undefined, omitModelCoauthor: false });
    const instance = new COMMIT_PLAN.CommandClass({ repoPath }, { execFileAsync, configChain });

    await instance.run(dirPath, ID, MODEL_NAME, MODEL_EMAIL);

    expect(execFileAsync).toHaveBeenCalledWith('git', ['add', dirPath], { cwd: repoPath });

    const addIndex = execFileAsync.calls.all().findIndex((call) => call.args[1][0] === 'add');
    const commitIndex = execFileAsync.calls.all().findIndex((call) => call.args[1][0] === 'commit');

    expect(addIndex).toBeLessThan(commitIndex);
  });
});

itConcatenatesCommitAndPushOutput(COMMIT_PLAN);
