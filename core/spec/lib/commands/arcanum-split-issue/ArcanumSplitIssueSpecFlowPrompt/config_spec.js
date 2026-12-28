import {
  splitIssueSpecFlowPromptSetup
} from '../../../../support/factories/splitIssueSpecFlowPromptSetup.js';

describe('ArcanumSplitIssueSpecFlowPrompt ask_spec_flow=false', () => {
  const fixture = splitIssueSpecFlowPromptSetup();
  const { writeConfig, call, manifest } = fixture;

  ['local', 'repo', 'global'].forEach((tier) => {
    it(`answers from spec_flow at the ${tier} tier without reading the terminal`, async () => {
      await writeConfig(tier, { spec_flow: 'specs-first', ask_spec_flow: false });

      const { stdout, code, tty } = await call();

      expect(stdout).toEqual(`FLOW=specs-first\nSOURCE=${tier}\n`);
      expect(code).toEqual(0);
      expect(tty.questions).toEqual([]);
      expect(tty.output).toEqual('');
      expect((await manifest()).flow).toEqual('specs-first');
    });
  });

  it('answers none with SOURCE=default when spec_flow is unset', async () => {
    await writeConfig('repo', { ask_spec_flow: false });

    const { stdout, code, tty } = await call();

    expect(stdout).toEqual('FLOW=none\nSOURCE=default\n');
    expect(code).toEqual(0);
    expect(tty.questions).toEqual([]);
    expect((await manifest()).flow).toEqual('none');
  });

  it('does not even open the terminal', async () => {
    await writeConfig('repo', { spec_flow: 'none', ask_spec_flow: false });

    const { code } = await call({ available: false });

    expect(code).toEqual(0);
  });
});

describe('ArcanumSplitIssueSpecFlowPrompt invalid or non-boolean config', () => {
  const fixture = splitIssueSpecFlowPromptSetup();
  const { writeConfig, call, stderrText } = fixture;

  it('warns, asks and pre-selects none on an invalid spec_flow, even with ask_spec_flow=false', async () => {
    await writeConfig('repo', { spec_flow: 'later', ask_spec_flow: false });

    const { stdout, tty } = await call({ answers: [''] });

    expect(stderrText()).toContain('unrecognized arcanum-split-issue.spec_flow value \'later\'');
    expect(tty.questions.length).toEqual(1);
    expect(tty.output).toContain('(default)');
    expect(stdout).toEqual('FLOW=none\nSOURCE=prompt\n');
  });

  it('exits 4 with DEFAULT=none on an invalid spec_flow and no terminal', async () => {
    await writeConfig('repo', { spec_flow: 'later', ask_spec_flow: false });

    const { stdout, code } = await call({ available: false });

    expect(code).toEqual(4);
    expect(stdout).toContain('DEFAULT=none\n');
  });

  it('warns and treats a non-boolean ask_spec_flow as true', async () => {
    await writeConfig('repo', { spec_flow: 'specs-first', ask_spec_flow: 'false' });

    const { stdout, tty } = await call({ answers: ['2'] });

    expect(stderrText()).toContain('unrecognized arcanum-split-issue.ask_spec_flow');
    expect(tty.questions.length).toEqual(1);
    expect(stdout).toEqual('FLOW=specs-inline\nSOURCE=prompt\n');
  });
});
