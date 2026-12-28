import { mkdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import SplitManifest from '../../../../../lib/commands/arcanum-split-issue/SplitManifest.js';
import {
  ISSUE_ID,
  splitIssueSpecFlowPromptSetup
} from '../../../../support/factories/splitIssueSpecFlowPromptSetup.js';

describe('ArcanumSplitIssueSpecFlowPrompt --recorded', () => {
  const fixture = splitIssueSpecFlowPromptSetup();
  const { writeConfig, call, stderrText } = fixture;
  let stderr;

  beforeEach(() => {
    stderr = fixture.stderr;
  });

  it('prints empty values when nothing is recorded', async () => {
    const { stdout, code, tty } = await call({ args: ['--issue', ISSUE_ID, '--recorded'] });

    expect(stdout).toEqual('FLOW=\nHUB=\n');
    expect(code).toEqual(0);
    expect(tty.questions).toEqual([]);
  });

  it('prints the recorded flow and hub, without reading config or the terminal', async () => {
    const recorded = new SplitManifest(fixture.repoPath, ISSUE_ID);

    await recorded.setFlow('specs-inline');
    await recorded.setHub('docs/agents/specs/my-topic/specs.md');
    await writeConfig('repo', { spec_flow: 'later' });

    const { stdout, tty } = await call({ args: ['--issue', ISSUE_ID, '--recorded'] });

    expect(stdout).toEqual('FLOW=specs-inline\nHUB=docs/agents/specs/my-topic/specs.md\n');
    expect(stderr.write).not.toHaveBeenCalled();
    expect(tty.output).toEqual('');
  });

  it('exits 1 on a malformed manifest', async () => {
    const file = new SplitManifest(fixture.repoPath, ISSUE_ID).file;

    await mkdir(path.dirname(file), { recursive: true });
    await writeFile(file, '{ nope');

    const { code } = await call({ args: ['--issue', ISSUE_ID, '--recorded'] });

    expect(code).toEqual(1);
    expect(stderrText()).toContain('malformed split manifest');
  });
});

describe('ArcanumSplitIssueSpecFlowPrompt --set', () => {
  const fixture = splitIssueSpecFlowPromptSetup();
  const { call, manifest, stderrText } = fixture;

  ['specs-first', 'specs-inline', 'none'].forEach((flow) => {
    it(`records ${flow}`, async () => {
      const { stdout, code } = await call({ args: ['--issue', ISSUE_ID, '--set', flow] });

      expect(stdout).toEqual(`FLOW=${flow}\n`);
      expect(code).toEqual(0);
      expect(JSON.parse(await readFile(new SplitManifest(fixture.repoPath, ISSUE_ID).file, 'utf8')).flow)
        .toEqual(flow);
    });
  });

  it('exits 2 on an invalid flow, with the reason on stderr and nothing recorded', async () => {
    const { stdout, code } = await call({ args: ['--issue', ISSUE_ID, '--set', 'chat'] });

    expect(stdout).toEqual('');
    expect(code).toEqual(2);
    expect(stderrText()).toContain('invalid flow \'chat\'');
    expect(await manifest()).toBeNull();
  });
});

describe('ArcanumSplitIssueSpecFlowPrompt usage errors', () => {
  const fixture = splitIssueSpecFlowPromptSetup();
  const { call, stderrText } = fixture;

  [
    ['no arguments', []],
    ['a non-numeric id', ['--issue', 'abc']],
    ['a missing id', ['--issue']],
    ['a missing --set value', ['--issue', ISSUE_ID, '--set']],
    ['an unknown flag', ['--issue', ISSUE_ID, '--bogus']],
    ['--recorded with --set', ['--issue', ISSUE_ID, '--recorded', '--set', 'none']]
  ].forEach(([name, args]) => {
    it(`exits 1 on ${name}`, async () => {
      const { stdout, code } = await call({ args });

      expect(stdout).toEqual('');
      expect(code).toEqual(1);
      expect(stderrText()).toContain('Usage: spec_flow_prompt.sh');
    });
  });
});
