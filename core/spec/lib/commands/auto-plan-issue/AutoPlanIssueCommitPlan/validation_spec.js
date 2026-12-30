import { writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fakeConfigChain, fakeGitExecFileAsync } from '../../../../support/factories/commitCommandFixtures.js';
import {
  COMMIT_PLAN, commitCommandRepoFixture, ID, MODEL_EMAIL, MODEL_NAME
} from '../../../../support/factories/commitCommandSetup.js';
import {
  itRefusesDetachedHead, itValidatesArguments
} from '../../../../support/sharedExamples/commitCommandSharedExamples.js';

// `AutoPlanIssueCommitPlan` — see `support/factories/commitCommandSetup.js`.

itValidatesArguments(COMMIT_PLAN);

describe('AutoPlanIssueCommitPlan #run Spec declaration validation', () => {
  const state = commitCommandRepoFixture(COMMIT_PLAN);

  it('rejects a plan-relative declaration before git add', async () => {
    const { repoPath, dirPath } = state;
    await writeFile(path.join(dirPath, 'plan.md'), 'Spec: [Topic](../../specs/topic/specs.md)\n');
    const execFileAsync = fakeGitExecFileAsync();
    const configChain = fakeConfigChain({ omitModelCoauthor: false });
    const instance = new COMMIT_PLAN.CommandClass({ repoPath }, { execFileAsync, configChain });

    await expectAsync(instance.run(dirPath, ID, MODEL_NAME, MODEL_EMAIL)).toBeRejected();
    expect(execFileAsync.calls.allArgs().map(([, gitArgs]) => gitArgs[0])).toEqual(['branch']);
  });

  it('accepts a canonical directory-layout declaration', async () => {
    const { repoPath, dirPath } = state;
    await writeFile(path.join(dirPath, 'plan.md'), 'Spec: [Topic](docs/agents/specs/topic/specs.md)\n');
    const execFileAsync = fakeGitExecFileAsync();
    const configChain = fakeConfigChain({ omitModelCoauthor: false });
    const instance = new COMMIT_PLAN.CommandClass({ repoPath }, { execFileAsync, configChain });

    await expectAsync(instance.run(dirPath, ID, MODEL_NAME, MODEL_EMAIL)).toBeResolved();
    expect(execFileAsync.calls.allArgs().map(([, gitArgs]) => gitArgs[0])).toContain('add');
  });

  it('rejects a malformed declaration in a split-owner file', async () => {
    const { repoPath, dirPath } = state;
    await writeFile(path.join(dirPath, 'node.md'), 'Spec: Topic docs/agents/specs/topic/specs.md\n');
    const execFileAsync = fakeGitExecFileAsync();
    const configChain = fakeConfigChain({ omitModelCoauthor: false });
    const instance = new COMMIT_PLAN.CommandClass({ repoPath }, { execFileAsync, configChain });

    await expectAsync(instance.run(dirPath, ID, MODEL_NAME, MODEL_EMAIL)).toBeRejected();
    expect(execFileAsync.calls.allArgs().map(([, gitArgs]) => gitArgs[0])).toEqual(['branch']);
  });

  const good = 'Spec: [Topic](docs/agents/specs/topic/specs.md)';
  const bad = 'Spec: [Topic](../../specs/topic/specs.md)';

  [
    ['a second file of a split plan', { 'plan.md': `${good}\n`, 'node.md': `${bad}\n` }, 'node.md'],
    ['a second file of a single-owner pointer plan', { 'plan.md': `${good}\n`, 'backend.md': `# Backend\n\n${bad}\n` },
      'backend.md'],
    ['a second line of one file', { 'plan.md': `${good}\r\n\r\n${bad}\r\n` }, 'plan.md'],
    ['the first offending file in sorted order, after plan.md', { 'z.md': `${bad}\n`, 'a.md': `${bad}\n` }, 'a.md']
  ].forEach(([title, files, offending]) => {
    it(`rejects a bad declaration in ${title}, naming the file`, async () => {
      const { repoPath, dirPath } = state;
      await Promise.all(Object.entries(files).map(([name, content]) => writeFile(path.join(dirPath, name), content)));
      const execFileAsync = fakeGitExecFileAsync();
      const configChain = fakeConfigChain({ omitModelCoauthor: false });
      const instance = new COMMIT_PLAN.CommandClass({ repoPath }, { execFileAsync, configChain });

      await expectAsync(instance.run(dirPath, ID, MODEL_NAME, MODEL_EMAIL)).toBeRejectedWithError(
        `Error: invalid Spec: declaration in ${dirPath}/${offending}. Required repo-relative hub path: ` +
        'docs/agents/specs/<topic>.md or docs/agents/specs/<topic>/specs.md; offending declaration: ' +
        '../../specs/topic/specs.md'
      );
      expect(execFileAsync.calls.allArgs().map(([, gitArgs]) => gitArgs[0])).toEqual(['branch']);
    });
  });
});

describe('AutoPlanIssueCommitPlan #run plan_dir validation', () => {
  const state = commitCommandRepoFixture(COMMIT_PLAN);

  it('throws when plan_dir does not exist on disk', async () => {
    const { repoPath } = state;
    const execFileAsync = fakeGitExecFileAsync();
    const configChain = fakeConfigChain({ omitModelCoauthor: false });
    const instance = new COMMIT_PLAN.CommandClass({ repoPath }, { execFileAsync, configChain });
    const missingPlanDir = path.join(repoPath, 'docs', 'agents', 'plans', 'does-not-exist');

    await expectAsync(instance.run(missingPlanDir, ID, MODEL_NAME, MODEL_EMAIL)).toBeRejectedWithError(
      `Error: directory not found: ${missingPlanDir}`
    );
    expect(execFileAsync.calls.allArgs().map(([, gitArgs]) => gitArgs[0])).toEqual(['branch']);
  });
});

itRefusesDetachedHead(COMMIT_PLAN, {
  title: 'refuses before checking plan_dir, staging, committing or pushing',
  args: ({ repoPath }) => [
    path.join(repoPath, 'docs', 'agents', 'plans', 'does-not-exist'), ID, MODEL_NAME, MODEL_EMAIL
  ]
});
