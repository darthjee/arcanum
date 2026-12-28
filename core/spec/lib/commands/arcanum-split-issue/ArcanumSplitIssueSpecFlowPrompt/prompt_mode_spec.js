import ArcanumSplitIssueSpecFlowPrompt from '../../../../../lib/commands/arcanum-split-issue/ArcanumSplitIssueSpecFlowPrompt.js';
import SplitManifest from '../../../../../lib/commands/arcanum-split-issue/SplitManifest.js';
import FakeTty from '../../../../support/dummies/FakeTty.js';
import {
  ttyChoices
} from '../../../../support/sharedExamples/noTtyOptionParity.js';
import {
  ISSUE_ID,
  splitIssueSpecFlowPromptSetup
} from '../../../../support/factories/splitIssueSpecFlowPromptSetup.js';

describe('ArcanumSplitIssueSpecFlowPrompt prompt mode', () => {
  const fixture = splitIssueSpecFlowPromptSetup();
  const { writeConfig, call, manifest } = fixture;

  it('prompts with none pre-selected when nothing is configured', async () => {
    const { stdout, code, tty } = await call({ answers: [''] });

    expect(tty.output).toContain('3) Flow C: no spec (today\'s split) (default)');
    expect(tty.questions[0]).toEqual('Choose an option [3]: ');
    expect(stdout).toEqual('FLOW=none\nSOURCE=prompt\n');
    expect(code).toEqual(0);
    expect((await manifest()).flow).toEqual('none');
  });

  it('lists the four options in order, with no issue-derived text', async () => {
    const { tty } = await call({ answers: ['3'] });

    expect(ttyChoices(tty.output)).toEqual(['specs-first', 'specs-inline', 'none', 'chat']);
    expect(tty.output).not.toContain(ISSUE_ID);
  });

  it('pre-selects the configured flow', async () => {
    await writeConfig('repo', { spec_flow: 'specs-inline' });

    const { stdout, tty } = await call({ answers: [''] });

    expect(tty.output).toContain('2) Flow B: specs and implementation issues now (default)');
    expect(stdout).toEqual('FLOW=specs-inline\nSOURCE=prompt\n');
  });

  [
    ['1', 'specs-first'],
    ['2', 'specs-inline'],
    ['3', 'none'],
    ['specs-first', 'specs-first'],
    ['Specs-Inline', 'specs-inline']
  ].forEach(([answer, flow]) => {
    it(`accepts '${answer}' as ${flow} and records it`, async () => {
      const { stdout, code } = await call({ answers: [answer] });

      expect(stdout).toEqual(`FLOW=${flow}\nSOURCE=prompt\n`);
      expect(code).toEqual(0);
      expect((await manifest()).flow).toEqual(flow);
    });
  });

  it('re-asks on an unknown answer', async () => {
    const { stdout, tty } = await call({ answers: ['9', 'nope', '1'] });

    expect(tty.questions.length).toEqual(3);
    expect(stdout).toEqual('FLOW=specs-first\nSOURCE=prompt\n');
  });

  it('exits 3 on Chat and records nothing', async () => {
    const { stdout, code } = await call({ answers: ['4'] });

    expect(stdout).toEqual('CHOICE=chat\n');
    expect(code).toEqual(3);
    expect(await manifest()).toBeNull();
  });

  it('closes the terminal', async () => {
    const { tty } = await call({ answers: ['1'] });

    expect(tty.closed).toBeTrue();
  });
});

describe('ArcanumSplitIssueSpecFlowPrompt dismissal', () => {
  const fixture = splitIssueSpecFlowPromptSetup();
  const { call, manifest, isolatedEnv } = fixture;
  let stderr;

  beforeEach(() => {
    stderr = fixture.stderr;
  });

  it('exits 130 at EOF with nothing on stdout and nothing recorded', async () => {
    const { stdout, code } = await call({ answers: [] });

    expect(stdout).toEqual('');
    expect(code).toEqual(130);
    expect(await manifest()).toBeNull();
  });

  it('exits 130 when the terminal fails mid-prompt', async () => {
    const tty = new FakeTty();

    tty.ask = () => {
      throw new Error('EIO');
    };

    const command = new ArcanumSplitIssueSpecFlowPrompt(
      { repoPath: fixture.repoPath },
      { env: isolatedEnv(), stderr, ttyFactory: () => tty }
    );
    const error = await command.run('--issue', ISSUE_ID).catch((thrown) => thrown);

    expect(error.exitCode).toEqual(130);
    expect(error.stdout).toEqual('');
    expect(await manifest()).toBeNull();
  });

  it('leaves an existing manifest untouched', async () => {
    await new SplitManifest(fixture.repoPath, ISSUE_ID).setFlow('specs-first');

    await call({ answers: [] });

    expect((await manifest()).flow).toEqual('specs-first');
  });
});
