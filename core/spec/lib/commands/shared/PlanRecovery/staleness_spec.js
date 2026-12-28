import {
  OTHER_HUB, PLAN_DIR, SUMMARY, planContent, planRecoveryFixture
} from '../../../../support/factories/planRecoveryFixture.js';
import { HUB, PART_B, output } from '../../../../support/factories/specTopic.js';
import { fallbackOptions } from '../../../../support/sharedExamples/noTtyOptionParity.js';

describe('PlanRecovery when the plan is not stale', () => {
  const fixture = planRecoveryFixture();
  const { menu, noTty, commitPlan, read } = fixture;

  beforeEach(async () => {
    await commitPlan();
  });

  it('prints STALE=false without prompting', async () => {
    const { stdout, code, tty } = await menu([]);

    expect(stdout).toEqual(output('STALE=false'));
    expect(code).toEqual(0);
    expect(tty.questions).toEqual([]);
    expect(tty.output).toEqual('');
  });

  it('prints nothing for --diff', async () => {
    expect(await menu([], '--diff')).toEqual(jasmine.objectContaining({ stdout: '', code: 0 }));
  });

  ['--restamp', '--replan'].forEach((flag) => {
    it(`rejects ${flag} with exit 2, the reason on stderr`, async () => {
      const { stdout, code } = await noTty(flag);

      expect(code).toEqual(2);
      expect(stdout).toEqual(output(`REJECTED=${flag} does not apply: the plan is not stale`));
      expect(fixture.stderr.write).toHaveBeenCalledWith(`arcanum: ${flag} does not apply: the plan is not stale\n`);
      expect(await read(`${PLAN_DIR}/plan.md`)).toEqual(planContent(HUB, fixture.stamp));
    });
  });

  it('is not stale when the spec is not ready (the spec dialogue handles it)', async () => {
    await fixture.repo.git('rm', '--quiet', PART_B);
    await fixture.repo.commit('delete b');

    expect((await menu([])).stdout).toEqual(output('STALE=false'));
  });
});

describe('PlanRecovery the kind of staleness and the options', () => {
  const fixture = planRecoveryFixture();
  const { call, noTty, commitPlan, changeSpec } = fixture;

  [
    ['row 3: the issue declares no spec', async () => {
      fixture.body = '## Context';
      await commitPlan();
    }, 'hub'],
    ['row 4: the plan names no spec', () => commitPlan(null), 'hub'],
    ['row 5: the plan names another hub', async () => {
      await fixture.repo.write(OTHER_HUB, '# Other\n');
      await fixture.repo.commit('other');
      await commitPlan(OTHER_HUB);
    }, 'hub'],
    ['row 6c: the revision changed', async () => {
      await commitPlan();
      await changeSpec();
    }, 'revision']
  ].forEach(([title, setup, kind]) => {
    it(`maps ${title} to KIND=${kind}`, async () => {
      await setup();

      const { stdout, code } = await noTty();
      const options = kind === 'revision' ? ['replan', 'restamp', 'keep', 'chat'] : ['replan', 'keep', 'chat'];

      expect(code).toEqual(4);
      expect(stdout).toMatch(new RegExp(`^STALE=true\nKIND=${kind}\nFALLBACK=chat\nMESSAGE=spec changed since planning: `));
      expect(fallbackOptions(stdout)).toEqual(options);
    });
  });

  it('maps row 6d (same hub, missing) to KIND=hub', async () => {
    await commitPlan();

    const preflight = {
      inspect: jasmine.createSpy('inspect').and.resolveTo({
        verdict: 'changed',
        summary: SUMMARY,
        result: { state: 'ready', hub: HUB, parts: [], warnings: [] },
        plan: { hub: HUB, stamped: fixture.stamp, drift: 'missing' }
      })
    };

    const { stdout, code } = await call({ available: false, args: ['7', PLAN_DIR], deps: { preflight } });

    expect(code).toEqual(4);
    expect(stdout).toContain('KIND=hub\n');
    expect(fallbackOptions(stdout)).toEqual(['replan', 'keep', 'chat']);
    expect(preflight.inspect).toHaveBeenCalledWith('7', PLAN_DIR);
  });
});
