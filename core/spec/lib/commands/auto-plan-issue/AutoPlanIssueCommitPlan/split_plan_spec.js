import AutoPlanIssueCommitPlan from '../../../../../lib/commands/auto-plan-issue/AutoPlanIssueCommitPlan.js';
import SpecDrift from '../../../../../lib/commands/shared/SpecDrift.js';
import SpecPreflight from '../../../../../lib/commands/shared/SpecPreflight.js';
import IssueClientFactory from '../../../../../lib/utils/github/IssueClientFactory.js';
import { fakeConfigChain, fakeGitExecFileAsync } from '../../../../support/factories/commitCommandFixtures.js';
import { ID, MODEL_EMAIL, MODEL_NAME } from '../../../../support/factories/commitCommandSetup.js';
import { HUB, output, PLAN_DIR, POINTER } from '../../../../support/factories/specPreflightFixture.js';
import { createSpecRepo } from '../../../../support/utils/specRepo.js';

describe('AutoPlanIssueCommitPlan #run a split plan built from the stamped SPEC_LINE', () => {
  let repo;

  beforeEach(async () => {
    repo = await createSpecRepo();
    await repo.write(HUB, '# Spec: My topic\n');

    const stamp = await new SpecDrift({ repoPath: repo.repoPath }).run('--stamp', HUB);
    const [revision, specLine] = stamp.trimEnd().split('\n').map((line) => line.slice(line.indexOf('=') + 1));
    const lines = `${specLine}\nSpec revision: \`${revision}\`\n`;

    await repo.write(`${PLAN_DIR}/plan.md`, `# Plan\n\n## Overview\n${lines}`);
    await repo.write(`${PLAN_DIR}/node.md`, `# Node\n\n## Context\n${lines}`);
    await repo.write(`${PLAN_DIR}/scripter.md`, `# Scripter\n\n## Context\n${lines}`);
  });

  afterEach(async () => {
    await repo.cleanup();
  });

  it('passes commit validation', async () => {
    const execFileAsync = fakeGitExecFileAsync();
    const configChain = fakeConfigChain({ omitModelCoauthor: false });
    const command = new AutoPlanIssueCommitPlan({ repoPath: repo.repoPath }, { execFileAsync, configChain });

    await expectAsync(command.run(`${repo.repoPath}/${PLAN_DIR}`, ID, MODEL_NAME, MODEL_EMAIL)).toBeResolved();
    expect(execFileAsync.calls.allArgs().map(([, gitArgs]) => gitArgs[0])).toContain('add');
  });

  it('has no spec drift', async () => {
    const result = await new SpecDrift({ repoPath: repo.repoPath }).check(PLAN_DIR);

    expect(result.hub).toBe(HUB);
    expect(result.drift).toBe('none');
  });

  it('passes the spec preflight', async () => {
    const issueClientFactory = new IssueClientFactory();

    spyOn(issueClientFactory, 'issueClient').and.returnValue({ getIssue: async () => ({ body: POINTER }) });

    const preflight = new SpecPreflight({ repoPath: repo.repoPath }, { issueClientFactory });

    expect(await preflight.run(ID, PLAN_DIR)).toEqual(output('ok', '', HUB));
  });
});
