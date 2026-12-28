import ArcanumSplitIssueSpecFlowDraft from '../../../../../lib/commands/arcanum-split-issue/ArcanumSplitIssueSpecFlowDraft.js';
import {
  HUB,
  splitIssueSpecFlowDraftSetup
} from '../../../../support/factories/splitIssueSpecFlowDraftSetup.js';

describe('ArcanumSplitIssueSpecFlowDraft suggest-hub', () => {
  const fixture = splitIssueSpecFlowDraftSetup();
  const { call } = fixture;
  let manifest;

  beforeEach(() => {
    manifest = fixture.manifest;
  });

  [
    ['Spec-first split flow', 'docs/agents/specs/spec-first-split-flow/specs.md'],
    ['  Hello,   World!!  ', 'docs/agents/specs/hello-world/specs.md'],
    ['Fix #123: the (bug)', 'docs/agents/specs/fix-123-the-bug/specs.md'],
    ['ÅÄÖ Über 2', 'docs/agents/specs/ber-2/specs.md'],
    ['a', 'docs/agents/specs/a/specs.md']
  ].forEach(([title, hub]) => {
    it(`turns '${title}' into ${hub}`, async () => {
      expect(await call('suggest-hub', title)).toEqual({ stdout: `HUB=${hub}\n`, code: 0 });
    });
  });

  it('produces a path SpecHubPointer accepts', async () => {
    await manifest.setFlow('specs-first');

    const { stdout } = await call('suggest-hub', 'Some Parent: Title');

    expect((await call('hub', stdout.slice('HUB='.length).trim())).code).toEqual(0);
  });

  it('exits 2 when the title has nothing to build a topic from', async () => {
    const { stdout, code } = await call('suggest-hub', '!!! ---');

    expect(code).toEqual(2);
    expect(stdout).toMatch(/^ERROR=/);
  });

  it('writes nothing, not even without a manifest', async () => {
    await call('suggest-hub', 'Some title');

    expect(await manifest.read()).toBeNull();
  });

  it('exits 1 without a title', async () => {
    expect((await call('suggest-hub')).code).toEqual(1);
  });
});

describe('ArcanumSplitIssueSpecFlowDraft hub', () => {
  const fixture = splitIssueSpecFlowDraftSetup();
  const { call, stderrText } = fixture;
  let manifest;

  beforeEach(() => {
    manifest = fixture.manifest;
  });

  ['docs/agents/specs/topic.md', 'docs/agents/specs/my-topic/specs.md'].forEach((hub) => {
    it(`accepts and records ${hub}`, async () => {
      await manifest.setFlow('specs-first');

      expect(await call('hub', hub)).toEqual({ stdout: `HUB=${hub}\n`, code: 0 });
      expect((await manifest.read()).hub).toEqual(hub);
    });
  });

  [
    ['a parent-directory escape', 'docs/agents/specs/../plans/x.md'],
    ['an absolute path', '/etc/passwd'],
    ['an absolute path under specs', '/repo/docs/agents/specs/topic.md'],
    ['a non-hub part', 'docs/agents/specs/my-topic/part-a.md'],
    ['a non-canonical path', 'docs/agents/specs//topic.md'],
    ['a dot segment', 'docs/agents/specs/./topic.md'],
    ['a path outside the specs root', 'docs/agents/plans/topic.md'],
    ['an upper-case topic', 'docs/agents/specs/Topic.md'],
    ['an empty path', '']
  ].forEach(([name, hub]) => {
    it(`rejects ${name}, writing nothing`, async () => {
      await manifest.setFlow('specs-first');

      const { stdout, code } = await call('hub', hub);

      expect(code).toEqual(2);
      expect(stdout).toMatch(/^ERROR=Invalid spec hub path/);
      expect((await manifest.read()).hub).toBeNull();
    });
  });

  it('strips control characters from the echoed path', async () => {
    await manifest.setFlow('specs-first');

    const { stdout } = await call('hub', 'docs/agents/specs/x\u001b[31m\nmore.md');

    expect(stdout).not.toContain('\u001b');
    expect(stdout.trim().split('\n').length).toEqual(1);
  });

  it('exits 1 when no flow is recorded', async () => {
    expect((await call('hub', HUB)).code).toEqual(1);
    expect(stderrText()).toContain('no spec flow recorded');
  });

  it('exits 1 for flow none', async () => {
    await manifest.setFlow('none');

    expect((await call('hub', HUB)).code).toEqual(1);
    expect((await manifest.read()).hub).toBeNull();
  });

  it('exits 1 without exactly one argument', async () => {
    await manifest.setFlow('specs-first');

    expect((await call('hub')).code).toEqual(1);
    expect((await call('hub', HUB, 'extra')).code).toEqual(1);
  });
});

describe('ArcanumSplitIssueSpecFlowDraft usage', () => {
  const fixture = splitIssueSpecFlowDraftSetup();
  const { call, stderrText } = fixture;
  let stderr;

  beforeEach(() => {
    stderr = fixture.stderr;
  });

  it('exits 1 on an unknown subcommand', async () => {
    const { stdout, code } = await call('bogus');

    expect(stdout).toEqual('');
    expect(code).toEqual(1);
    expect(stderrText()).toContain('unknown subcommand');
    expect(stderrText()).toContain('Usage: spec_flow_draft.sh');
  });

  it('exits 1 on a missing subcommand', async () => {
    expect((await call()).code).toEqual(1);
  });

  it('exits 1 on a non-numeric id', async () => {
    const command = new ArcanumSplitIssueSpecFlowDraft({ repoPath: fixture.repoPath }, { stderr });
    const error = await command.run('abc', 'check').catch((thrown) => thrown);

    expect(error.exitCode).toEqual(1);
  });
});
