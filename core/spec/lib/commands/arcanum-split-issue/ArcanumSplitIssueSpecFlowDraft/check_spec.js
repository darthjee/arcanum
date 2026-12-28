import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import {
  ISSUE_ID,
  splitIssueSpecFlowDraftSetup
} from '../../../../support/factories/splitIssueSpecFlowDraftSetup.js';

describe('ArcanumSplitIssueSpecFlowDraft check', () => {
  const fixture = splitIssueSpecFlowDraftSetup();
  const { call, writeDraft, record, stderrText } = fixture;
  let manifest;

  beforeEach(() => {
    manifest = fixture.manifest;
  });

  /**
   * Writes drafts and records their types.
   * @param {string} flow - the flow.
   * @param {string[]} types - each draft's type, in count order.
   * @returns {Promise<void>} resolves once recorded.
   */
  async function setUp(flow, types) {
    await record(flow);

    for (const [index, type] of types.entries()) {
      const name = `${ISSUE_ID}_${String(index + 1).padStart(2, '0')}_${type}.md`;
      const file = await writeDraft(name);

      await call('type', file, type);
    }
  }

  it('passes a Flow A set, with and without enhancements', async () => {
    await setUp('specs-first', ['generation', 'enhancement', 'enhancement', 'implementation_split', 'fold']);

    expect(await call('check')).toEqual({ stdout: 'STATUS=ok\n', code: 0 });
  });

  it('passes a minimal Flow A set', async () => {
    await setUp('specs-first', ['generation', 'implementation_split', 'fold']);

    expect((await call('check')).code).toEqual(0);
  });

  it('passes a Flow B set with several implementations', async () => {
    await setUp('specs-inline', ['generation', 'enhancement', 'implementation', 'implementation', 'fold']);

    expect(await call('check')).toEqual({ stdout: 'STATUS=ok\n', code: 0 });
  });

  it('fails on an untyped draft', async () => {
    await setUp('specs-first', ['generation', 'implementation_split']);
    await writeDraft('999_03_fold.md');

    expect(await call('check')).toEqual({
      stdout: 'STATUS=invalid\nREASON=draft 999_03_fold.md has no type recorded\n',
      code: 2
    });
  });

  it('fails on a type recorded for a missing draft', async () => {
    await setUp('specs-first', ['generation', 'implementation_split', 'fold']);
    await manifest.setType('999_09_ghost.md', 'enhancement');

    expect(await call('check')).toEqual({
      stdout: 'STATUS=invalid\nREASON=type recorded for 999_09_ghost.md, but no such draft exists\n',
      code: 2
    });
  });

  it('fails on the wrong order', async () => {
    await setUp('specs-first', ['generation', 'implementation_split', 'enhancement', 'fold']);

    const { stdout, code } = await call('check');

    expect(code).toEqual(2);
    expect(stdout).toEqual('STATUS=invalid\nREASON=expected fold at position 3, got enhancement\n');
  });

  it('fails a Flow B set with no implementation, suggesting Flow A', async () => {
    await setUp('specs-inline', ['generation', 'enhancement', 'fold']);

    const { stdout, code } = await call('check');

    expect(code).toEqual(2);
    expect(stdout).toContain('STATUS=invalid\nREASON=');
    expect(stdout).toContain('at least one implementation issue');
    expect(stdout).toContain('Flow A');
  });

  it('fails a Flow A set with two implementation_split issues', async () => {
    await setUp('specs-first', ['generation', 'implementation_split', 'implementation_split', 'fold']);

    const { stdout, code } = await call('check');

    expect(code).toEqual(2);
    expect(stdout).toEqual('STATUS=invalid\nREASON=expected fold at position 3, got implementation_split\n');
  });

  it('fails when there are no drafts at all', async () => {
    await record('specs-first');

    expect((await call('check')).code).toEqual(2);
  });

  it('orders drafts by count, not by recorded order', async () => {
    await record('specs-first');

    for (const [name, type] of [
      ['999_03_c.md', 'fold'], ['999_01_a.md', 'generation'], ['999_02_b.md', 'implementation_split']
    ]) {
      await call('type', await writeDraft(name), type);
    }

    expect((await call('check')).code).toEqual(0);
  });

  it('ignores other issues\' drafts and the manifest file', async () => {
    await setUp('specs-first', ['generation', 'implementation_split', 'fold']);
    await writeDraft('1000_01_other.md');

    expect((await call('check')).code).toEqual(0);
  });

  it('returns ok for flow none', async () => {
    await manifest.setFlow('none');
    await writeDraft('999_01_a.md');

    expect(await call('check')).toEqual({ stdout: 'STATUS=ok\n', code: 0 });
  });

  it('returns ok when there is no manifest', async () => {
    expect(await call('check')).toEqual({ stdout: 'STATUS=ok\n', code: 0 });
  });

  it('exits 1 on a malformed manifest', async () => {
    await mkdir(path.dirname(manifest.file), { recursive: true });
    await writeFile(manifest.file, '{ nope');

    expect((await call('check')).code).toEqual(1);
    expect(stderrText()).toContain('malformed split manifest');
  });

  it('exits 1 on arguments', async () => {
    expect((await call('check', 'extra')).code).toEqual(1);
  });
});
