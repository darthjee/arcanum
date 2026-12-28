import { readdir } from 'node:fs/promises';
import path from 'node:path';
import SpecDrift from '../../../../../lib/commands/shared/SpecDrift.js';
import {
  PLAN_DIR, planContent, planRecoveryFixture
} from '../../../../support/factories/planRecoveryFixture.js';
import { HUB, output } from '../../../../support/factories/specTopic.js';
import { captureRejection } from '../../../../support/utils/captureRejection.js';

describe('PlanRecovery --restamp', () => {
  const fixture = planRecoveryFixture();
  const { call, noTty, revisionOf, commitPlan, read, changeSpec } = fixture;

  let revision;

  beforeEach(async () => {
    await commitPlan();
    await changeSpec();
    revision = await revisionOf(HUB);
  });

  it('rewrites only the column-0 stamps of the top-level files', async () => {
    const { stdout, code } = await noTty('--restamp');

    expect(code).toEqual(0);
    expect(stdout).toEqual(output(
      'STALE=true', 'KIND=revision', 'CHOICE=restamp',
      `RESTAMPED=${PLAN_DIR}/node.md`, `RESTAMPED=${PLAN_DIR}/plan.md`, `REVISION=${revision}`
    ));
    expect(await read(`${PLAN_DIR}/plan.md`)).toEqual(planContent(HUB, revision));
    expect(await read(`${PLAN_DIR}/node.md`))
      .toEqual(`# Node\n\nSpec revision: \`${revision}\`\n\n    Spec revision: \`${fixture.stamp}\`\n`);
    expect(await read(`${PLAN_DIR}/node/01-step.md`)).toEqual(`Spec revision: \`${fixture.stamp}\`\n`);
  });

  it('leaves the plan without drift', async () => {
    await noTty('--restamp');

    expect((await new SpecDrift({ repoPath: fixture.repo.repoPath }).check(PLAN_DIR)).drift).toEqual('none');
  });

  it('accepts a plan directory with a trailing slash', async () => {
    const { stdout } = await call({ available: false, args: ['7', `${PLAN_DIR}/`, '--restamp'] });

    expect(stdout).toContain(`RESTAMPED=${PLAN_DIR}/plan.md\n`);
  });

  it('fails when the plan still drifts afterwards', async () => {
    const drift = new SpecDrift({ repoPath: fixture.repo.repoPath });
    const check = drift.check.bind(drift);
    let calls = 0;

    spyOn(drift, 'check').and.callFake(async (dir) => {
      calls += 1;

      return calls === 1 ? check(dir) : { hub: HUB, drift: 'changed' };
    });

    const error = await captureRejection(call({ available: false, args: ['7', PLAN_DIR, '--restamp'], deps: { drift } }));

    expect(error.message).toEqual(`the plan in ${PLAN_DIR} still drifts after re-stamping (changed)`);
  });
});

describe('PlanRecovery --restamp for KIND=hub', () => {
  const fixture = planRecoveryFixture();
  const { noTty, commitPlan, read } = fixture;

  it('is rejected with exit 2 and changes nothing', async () => {
    fixture.body = '## Context';
    await commitPlan();

    const { stdout, code } = await noTty('--restamp');

    expect(code).toEqual(2);
    expect(stdout).toEqual(output('REJECTED=--restamp does not apply: the plan is stale for a hub change'));
    expect(await read(`${PLAN_DIR}/plan.md`)).toEqual(planContent(HUB, fixture.stamp));
  });
});

describe('PlanRecovery --replan', () => {
  const fixture = planRecoveryFixture();
  const { noTty, commitPlan } = fixture;

  it('empties the plan directory and keeps it', async () => {
    fixture.body = '## Context';
    await commitPlan();

    const { stdout, code } = await noTty('--replan');

    expect(code).toEqual(0);
    expect(stdout).toEqual(output('STALE=true', 'KIND=hub', 'CHOICE=replan', `REMOVED=${PLAN_DIR}`));
    expect(await readdir(path.join(fixture.repo.repoPath, PLAN_DIR))).toEqual([]);
  });
});
