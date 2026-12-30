import { readdir } from 'node:fs/promises';
import path from 'node:path';
import PlanRecovery from '../../../../../lib/commands/shared/PlanRecovery.js';
import DispatchFailure from '../../../../../lib/utils/errors/DispatchFailure.js';
import FakeTty from '../../../../support/dummies/FakeTty.js';
import {
  PLAN_DIR, SUMMARY, planContent, planRecoveryFixture
} from '../../../../support/factories/planRecoveryFixture.js';
import { HUB, PART_A, output } from '../../../../support/factories/specTopic.js';
import {
  fallbackOptions, registerNoTtyOptionParity, ttyChoices
} from '../../../../support/sharedExamples/noTtyOptionParity.js';
import { captureRejection } from '../../../../support/utils/captureRejection.js';

describe('PlanRecovery without a TTY', () => {
  const fixture = planRecoveryFixture();
  const { noTty, revisionOf, commitPlan, read, changeSpec } = fixture;

  beforeEach(async () => {
    await commitPlan();
    await changeSpec();
  });

  it('exits 4 with the fallback lines', async () => {
    const revision = await revisionOf(HUB);

    expect(await noTty()).toEqual(jasmine.objectContaining({
      code: 4,
      stdout: output(
        'STALE=true',
        'KIND=revision',
        'FALLBACK=chat',
        `MESSAGE=${SUMMARY}`,
        `MESSAGE=the spec at ${HUB} changed since the plan was stamped (${fixture.stamp} -> ${revision})`,
        'OPTION=replan',
        'OPTION=restamp',
        'OPTION=keep',
        'OPTION=chat'
      )
    }));
  });

  it('honours ARCANUM_TTY_DEVICE: a missing device is no TTY', async () => {
    const command = new PlanRecovery(
      { repoPath: fixture.repo.repoPath },
      { issueClientFactory: fixture.issueClientFactory, stderr: fixture.stderr, env: { ARCANUM_TTY_DEVICE: path.join(fixture.repo.rootPath, 'missing-tty') } }
    );
    const error = await captureRejection(command.run('7', PLAN_DIR));

    expect(error).toEqual(jasmine.any(DispatchFailure));
    expect(error.exitCode).toEqual(4);
    expect(error.stdout).toContain('FALLBACK=chat\n');
  });

  it('does not change the plan', async () => {
    await noTty();

    expect(await read(`${PLAN_DIR}/plan.md`)).toEqual(planContent(HUB, fixture.stamp));
  });
});

describe('PlanRecovery with a TTY', () => {
  const fixture = planRecoveryFixture();
  const { menu, noTty, revisionOf, commitPlan, read, changeSpec } = fixture;

  beforeEach(async () => {
    await commitPlan();
    await changeSpec();
  });

  it('shows the summary, the spec diff and the menu', async () => {
    const { tty } = await menu(['keep']);

    expect(tty.output).toContain(SUMMARY);
    expect(tty.output).toContain('+Changed content.');
    expect(tty.output).toContain(`--- a/${PART_A}`);
    expect(ttyChoices(tty.output)).toEqual(['replan', 'restamp', 'keep', 'chat']);
  });

  it('gives CHOICE=keep and leaves the plan untouched', async () => {
    const { stdout, code } = await menu(['keep']);

    expect(stdout).toEqual(output('STALE=true', 'KIND=revision', 'CHOICE=keep'));
    expect(code).toEqual(0);
    expect(await read(`${PLAN_DIR}/plan.md`)).toEqual(planContent(HUB, fixture.stamp));
  });

  it('re-asks on an unknown answer', async () => {
    const { stdout, tty } = await menu(['nonsense', '9', '3']);

    expect(stdout).toEqual(output('STALE=true', 'KIND=revision', 'CHOICE=keep'));
    expect(tty.questions.length).toEqual(3);
  });

  it('gives CHOICE=keep at EOF', async () => {
    expect((await menu([])).stdout).toEqual(output('STALE=true', 'KIND=revision', 'CHOICE=keep'));
  });

  it('gives CHOICE=keep when the TTY fails mid-prompt, and closes it', async () => {
    const tty = new FakeTty();

    tty.ask = () => {
      throw new Error('EIO');
    };
    tty.write = () => {
      throw new Error('EIO');
    };

    const command = new PlanRecovery({ repoPath: fixture.repo.repoPath }, { issueClientFactory: fixture.issueClientFactory, tty, stderr: fixture.stderr });

    expect(await command.run('7', PLAN_DIR)).toEqual(output('STALE=true', 'KIND=revision', 'CHOICE=keep'));
    expect(tty.closed).toBeTrue();
  });

  it('exits 3 on chat', async () => {
    const { stdout, code, tty } = await menu(['chat']);

    expect(code).toEqual(3);
    expect(stdout).toEqual(output('STALE=true', 'KIND=revision', 'CHOICE=chat'));
    expect(tty.closed).toBeTrue();
  });

  it('re-stamps on restamp', async () => {
    const revision = await revisionOf(HUB);
    const { stdout, code } = await menu(['restamp']);

    expect(code).toEqual(0);
    expect(stdout).toEqual(output(
      'STALE=true', 'KIND=revision', 'CHOICE=restamp',
      `RESTAMPED=${PLAN_DIR}/node.md`, `RESTAMPED=${PLAN_DIR}/plan.md`, `REVISION=${revision}`
    ));
  });

  it('re-plans on replan (by number)', async () => {
    const { stdout } = await menu(['1']);

    expect(stdout).toEqual(output('STALE=true', 'KIND=revision', 'CHOICE=replan', `REMOVED=${PLAN_DIR}`));
    expect(await readdir(path.join(fixture.repo.repoPath, PLAN_DIR))).toEqual([]);
  });

  it('honours ARCANUM_TTY_DEVICE: an empty device is a dismissal', async () => {
    const command = new PlanRecovery(
      { repoPath: fixture.repo.repoPath }, { issueClientFactory: fixture.issueClientFactory, stderr: fixture.stderr, env: { ARCANUM_TTY_DEVICE: '/dev/null' } }
    );

    expect(await command.run('7', PLAN_DIR)).toEqual(output('STALE=true', 'KIND=revision', 'CHOICE=keep'));
  });

  describe('the options match the no-TTY fallback', () => {
    registerNoTtyOptionParity([
      {
        name: 'revision',
        tty: async () => ttyChoices((await menu(['keep'])).tty.output),
        fallback: async () => fallbackOptions((await noTty()).stdout)
      },
      {
        name: 'hub',
        tty: async () => {
          fixture.body = '## Context';

          return ttyChoices((await menu(['keep'])).tty.output);
        },
        fallback: async () => {
          fixture.body = '## Context';

          return fallbackOptions((await noTty()).stdout);
        }
      }
    ]);
  });
});
