import { mkdtemp, rm } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import {
  OTHER_HUB, PLAN_DIR, SUMMARY, planContent, planRecoveryFixture
} from '../../../../support/factories/planRecoveryFixture.js';
import { HUB, PART_A, HUB_CONTENT } from '../../../../support/factories/specTopic.js';
import { captureRejection } from '../../../../support/utils/captureRejection.js';

const USAGE = 'Usage: plan-recovery <repo_path> <issue_id> <plan_dir> [--diff | --restamp | --replan]';
const NO_BASELINE = 'no baseline: the plan was never committed\n';

describe('PlanRecovery --diff', () => {
  const fixture = planRecoveryFixture();
  const { call, menu, noTty, commitPlan, changeSpec } = fixture;

  it('prints the raw diff of the spec since the plan was committed, uncommitted edits included', async () => {
    await commitPlan();
    await changeSpec();

    const { stdout, code } = await noTty('--diff');

    expect(code).toEqual(0);
    expect(stdout).toMatch(new RegExp(`^diff --git a/${PART_A} b/${PART_A}\n`));
    expect(stdout).toContain('+Changed content.\n');
  });

  it('covers changes committed after the plan', async () => {
    await commitPlan();
    await fixture.repo.write(HUB, `${HUB_CONTENT}\nA new note.\n`);
    await fixture.repo.commit('edit hub');

    const { stdout } = await noTty('--diff');

    expect(stdout).toContain(`diff --git a/${HUB} b/${HUB}\n`);
    expect(stdout).toContain('+A new note.\n');
  });

  it('includes the plan\'s hub when it differs from the issue\'s', async () => {
    await fixture.repo.write(OTHER_HUB, '# Other\n');
    await fixture.repo.commit('other');
    await commitPlan(OTHER_HUB);
    await fixture.repo.write(OTHER_HUB, '# Other\n\nEdited.\n');

    const { stdout } = await noTty('--diff');

    expect(stdout).toContain(`diff --git a/${OTHER_HUB} b/${OTHER_HUB}\n`);
  });

  it('prints the no-baseline line when the plan was never committed', async () => {
    await fixture.repo.write(`${PLAN_DIR}/plan.md`, planContent(HUB, fixture.stamp));
    await changeSpec();

    expect((await noTty('--diff')).stdout).toEqual(NO_BASELINE);
  });

  it('shows the no-baseline line on the TTY too', async () => {
    await fixture.repo.write(`${PLAN_DIR}/plan.md`, planContent(HUB, fixture.stamp));
    await changeSpec();

    expect((await menu(['keep'])).tty.output).toContain(NO_BASELINE);
  });

  it('prints nothing when there is no spec file to compare', async () => {
    await commitPlan();

    const preflight = {
      inspect: jasmine.createSpy('inspect').and.resolveTo({
        verdict: 'changed',
        summary: SUMMARY,
        result: { state: 'none', hub: null, parts: [], warnings: [] },
        plan: { hub: 'docs/agents/specs/gone.md', drift: 'missing' }
      })
    };

    const { stdout, code } = await call({ available: false, args: ['7', PLAN_DIR, '--diff'], deps: { preflight } });

    expect(code).toEqual(0);
    expect(stdout).toEqual('');
  });
});

describe('PlanRecovery errors', () => {
  const fixture = planRecoveryFixture();
  const { call, noTty, commitPlan } = fixture;

  it('fails when the plan directory has no plan.md', async () => {
    const error = await captureRejection(noTty());

    expect(error.message).toContain('no plan.md in ');
  });

  [
    ['no arguments', []],
    ['a non-numeric issue id', ['abc', PLAN_DIR]],
    ['no plan dir', ['7']],
    ['an empty plan dir', ['7', '']],
    ['a plan dir starting with a dash', ['7', '--diff']],
    ['two action flags', ['7', PLAN_DIR, '--restamp', '--replan']]
  ].forEach(([title, args]) => {
    it(`prints usage for ${title}`, async () => {
      const error = await captureRejection(call({ args }));

      expect(error.message).toEqual(USAGE);
      expect(fixture.getIssue).not.toHaveBeenCalled();
    });
  });

  it('rejects an unknown flag', async () => {
    const error = await captureRejection(call({ args: ['7', PLAN_DIR, '--force'] }));

    expect(error.message).toEqual(`unknown argument '--force'\n${USAGE}`);
  });

  describe('plan directories outside the repository', () => {
    let outside;

    beforeEach(async () => {
      outside = await mkdtemp(path.join(os.tmpdir(), 'arcanum-core-plan-recovery-outside-'));
    });

    afterEach(async () => {
      await rm(outside, { recursive: true, force: true });
    });

    ['..', '../elsewhere', '.', '/', 'outside'].forEach((dir) => {
      it(`rejects ${dir}`, async () => {
        const planDir = dir === 'outside' ? outside : dir;
        const error = await captureRejection(call({ args: ['7', planDir, '--replan'] }));

        expect(error.message).toEqual(
          `the plan directory must be a repo-relative path inside the repository: ${planDir}`
        );
        expect(fixture.getIssue).not.toHaveBeenCalled();
      });
    });
  });

  it('lets a failed issue fetch bubble up', async () => {
    await commitPlan();
    fixture.getIssue.and.rejectWith(new Error('could not fetch issue #7'));

    const error = await captureRejection(noTty());

    expect(error.message).toEqual('could not fetch issue #7');
  });
});
