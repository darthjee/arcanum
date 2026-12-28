import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fakeConfigChain, fakeGitExecFileAsync } from '../../../../support/factories/commitCommandFixtures.js';
import {
  COMMIT_PLAN, commitCommandRepoFixture, ID, MODEL_EMAIL, MODEL_NAME
} from '../../../../support/factories/commitCommandSetup.js';

// `AutoPlanIssueCommitPlan` — see `support/factories/commitCommandSetup.js`.

const SPEC_A = 'docs/agents/specs/my-spec/specs.md';
const SPEC_B = 'docs/agents/specs/my-spec/dialogue.md';

describe('AutoPlanIssueCommitPlan #run --extra-path', () => {
  const state = commitCommandRepoFixture(COMMIT_PLAN);
  const commitCall = (execFileAsync) => execFileAsync.calls.all().find((call) => call.args[1][0] === 'commit');
  const gitSubcommands = (execFileAsync) => execFileAsync.calls.allArgs().map(([, gitArgs]) => gitArgs[0]);
  const build = (execFileAsync) => new COMMIT_PLAN.CommandClass(
    { repoPath: state.repoPath },
    { execFileAsync, configChain: fakeConfigChain({ agentEmail: undefined, omitModelCoauthor: false }) }
  );

  beforeEach(async () => {
    await mkdir(path.join(state.repoPath, 'docs', 'agents', 'specs', 'my-spec'), { recursive: true });
    await writeFile(path.join(state.repoPath, SPEC_A), '# Spec\n');
    await writeFile(path.join(state.repoPath, SPEC_B), '# Dialogue\n');
  });

  it('stages only the plan dir when no extra path is given', async () => {
    const execFileAsync = fakeGitExecFileAsync();

    await build(execFileAsync).run(state.dirPath, ID, MODEL_NAME, MODEL_EMAIL);

    expect(execFileAsync).toHaveBeenCalledWith('git', ['add', state.dirPath], { cwd: state.repoPath });
  });

  it('stages one extra path together with the plan dir, in the same commit', async () => {
    const execFileAsync = fakeGitExecFileAsync();

    await build(execFileAsync).run(state.dirPath, ID, MODEL_NAME, MODEL_EMAIL, '--extra-path', SPEC_A);

    expect(execFileAsync).toHaveBeenCalledWith('git', ['add', state.dirPath, SPEC_A], { cwd: state.repoPath });
    expect(gitSubcommands(execFileAsync).filter((name) => name === 'commit').length).toEqual(1);
    expect(commitCall(execFileAsync).args[2].input).toContain('docs(plan): add implementation plan (issue #999)');
  });

  it('stages two extra paths together with the plan dir, in the same commit', async () => {
    const execFileAsync = fakeGitExecFileAsync();

    await build(execFileAsync).run(
      state.dirPath, ID, MODEL_NAME, MODEL_EMAIL, '--extra-path', SPEC_A, '--extra-path', SPEC_B
    );

    expect(execFileAsync).toHaveBeenCalledWith(
      'git', ['add', state.dirPath, SPEC_A, SPEC_B], { cwd: state.repoPath }
    );
    expect(gitSubcommands(execFileAsync).filter((name) => name === 'commit').length).toEqual(1);
  });

  [
    { title: 'is outside docs/agents/specs/', value: 'docs/agents/plans/x.md', message: 'must be under' },
    { title: 'has a ".." segment', value: 'docs/agents/specs/../plans/x.md', message: 'invalid extra path' },
    { title: 'is absolute', value: '/etc/passwd', message: 'invalid extra path' },
    { title: 'does not exist', value: 'docs/agents/specs/missing.md', message: 'not found' }
  ].forEach(({ title, value, message }) => {
    it(`rejects an extra path that ${title}, before any git call`, async () => {
      const execFileAsync = fakeGitExecFileAsync();

      await expectAsync(
        build(execFileAsync).run(
          state.dirPath, ID, MODEL_NAME, MODEL_EMAIL, '--extra-path', SPEC_A, '--extra-path', value
        )
      ).toBeRejectedWithError(new RegExp(message));
      expect(execFileAsync).not.toHaveBeenCalled();
    });
  });

  it('rejects --extra-path without a value, before any git call', async () => {
    const execFileAsync = fakeGitExecFileAsync();

    await expectAsync(
      build(execFileAsync).run(state.dirPath, ID, MODEL_NAME, MODEL_EMAIL, '--extra-path')
    ).toBeRejectedWithError(COMMIT_PLAN.usage);
    expect(execFileAsync).not.toHaveBeenCalled();
  });

  it('rejects an unknown trailing argument, before any git call', async () => {
    const execFileAsync = fakeGitExecFileAsync();

    await expectAsync(
      build(execFileAsync).run(state.dirPath, ID, MODEL_NAME, MODEL_EMAIL, '--bogus', 'x')
    ).toBeRejectedWithError(COMMIT_PLAN.usage);
    expect(execFileAsync).not.toHaveBeenCalled();
  });
});
