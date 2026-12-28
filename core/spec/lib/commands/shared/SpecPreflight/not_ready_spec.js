import {
  HUB, OTHER_HUB, PLAN_DIR, output, specPreflightFixture, specPreflightRepoSetup
} from '../../../../support/factories/specPreflightFixture.js';

describe('SpecPreflight #run when the spec is not ready (rule 1)', () => {
  const fixture = specPreflightFixture();
  const { byHand } = specPreflightRepoSetup(fixture);

  it('fails with the summary auto-plan-issue builds, for a missing spec', async () => {
    const expected = await byHand();

    expect(expected).toContain('spec not ready: missing at ');
    expect(await fixture.command.run('994', PLAN_DIR)).toEqual(output('fail', expected));
  });

  it('fails with the summary auto-plan-issue builds, for a partial spec', async () => {
    await fixture.repo.write(HUB, '# Spec\n\n## Parts\n\n- [a](a.md)\n');
    await fixture.repo.commit('add hub');

    const expected = await byHand();

    expect(expected).toContain('spec not ready: partial at ');
    expect(await fixture.command.run('994', PLAN_DIR)).toEqual(output('fail', expected));
  });

  it('fails with the summary auto-plan-issue builds, for an invalid pointer', async () => {
    fixture.body = `**Spec hub:** [${HUB}](${OTHER_HUB})`;

    const expected = await byHand();

    expect(expected).toContain('spec not ready: invalid at ');
    expect(await fixture.command.run('994', PLAN_DIR)).toEqual(output('fail', expected));
  });

  it('fails for a malformed pointer, naming what it declares', async () => {
    fixture.body = '**Spec hub:** nothing useful';

    const summary = (await fixture.command.run('994', PLAN_DIR)).split('\n')[1];

    expect(summary).toMatch(/^SUMMARY=spec not ready: invalid at nothing useful; /);
  });

  it('does not read the plan', async () => {
    await fixture.command.run('994', PLAN_DIR);

    expect(fixture.drift.check).not.toHaveBeenCalled();
  });
});

describe('SpecPreflight #run the Spec Generation exemption', () => {
  const fixture = specPreflightFixture();
  const { byHand } = specPreflightRepoSetup(fixture);

  let labels;

  beforeEach(() => {
    labels = [{ name: 'Spec Generation' }];
    fixture.getIssue.and.callFake(async () => ({ body: fixture.body, labels }));
  });

  it('is ok for a spec that never existed (the fix)', async () => {
    expect(await fixture.command.run('994', PLAN_DIR)).toEqual(output('ok'));
    expect(fixture.drift.check).not.toHaveBeenCalled();
  });

  it('still fails for a spec that was folded/deleted', async () => {
    await fixture.repo.write(HUB, '# Spec\n');
    await fixture.repo.commit('add hub');
    await fixture.repo.git('rm', '--quiet', HUB);
    await fixture.repo.commit('remove hub');

    const expected = await byHand();

    expect(expected).toContain('spec not ready: missing at ');
    expect(await fixture.command.run('994', PLAN_DIR)).toEqual(output('fail', expected));
  });

  it('still fails for a partial spec', async () => {
    await fixture.repo.write(HUB, '# Spec\n\n## Parts\n\n- [a](a.md)\n');
    await fixture.repo.commit('add hub');

    const expected = await byHand();

    expect(expected).toContain('spec not ready: partial at ');
    expect(await fixture.command.run('994', PLAN_DIR)).toEqual(output('fail', expected));
  });

  it('still fails for an invalid pointer', async () => {
    fixture.body = `**Spec hub:** [${HUB}](${OTHER_HUB})`;

    const expected = await byHand();

    expect(expected).toContain('spec not ready: invalid at ');
    expect(await fixture.command.run('994', PLAN_DIR)).toEqual(output('fail', expected));
  });

  it('does not exempt a missing spec without the label (regression guard)', async () => {
    labels = [];

    const expected = await byHand();

    expect(expected).toContain('spec not ready: missing at ');
    expect(await fixture.command.run('994', PLAN_DIR)).toEqual(output('fail', expected));
  });
});
