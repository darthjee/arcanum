import { readFile } from 'node:fs/promises';
import {
  HUB,
  OTHER_HUB,
  POINTER,
  splitIssueSpecFlowDraftSetup
} from '../../../../support/factories/splitIssueSpecFlowDraftSetup.js';

describe('ArcanumSplitIssueSpecFlowDraft stamp', () => {
  const fixture = splitIssueSpecFlowDraftSetup();
  const { call, writeDraft, record, stderrText } = fixture;
  let manifest;

  beforeEach(() => {
    manifest = fixture.manifest;
  });

  it('stamps the pointer in pointer_copy mode, verbatim and idempotently', async () => {
    await manifest.setMode('pointer_copy', HUB);

    const file = await writeDraft('999_01_a.md');
    const first = await call('stamp', file);

    expect(first).toEqual({ stdout: 'STAMPED=docs/agents/issues/999_01_a.md\n', code: 0 });
    expect((await readFile(file, 'utf8')).split('\n')[2]).toEqual(POINTER);

    const before = await readFile(file, 'utf8');

    expect((await call('stamp', file)).code).toEqual(0);
    expect(await readFile(file, 'utf8')).toEqual(before);
    expect((await manifest.read()).types).toEqual({});
  });

  it('stamps in spec_driven mode without recording a type', async () => {
    await manifest.setMode('spec_driven', HUB);

    expect((await call('stamp', '999_01_a.md')).code).toEqual(1);
    await writeDraft('999_01_a.md');

    expect((await call('stamp', '999_01_a.md')).code).toEqual(0);
    expect((await manifest.read()).types).toEqual({});
  });

  it('is refused for flow none without a mode', async () => {
    await manifest.setFlow('none');

    const file = await writeDraft('999_01_a.md');

    expect((await call('stamp', file)).code).toEqual(1);
    expect(stderrText()).toContain('no pointer-copy or spec-driven mode recorded');
    expect(await readFile(file, 'utf8')).not.toContain('Spec hub');
  });

  it('is refused for Flow A, with no manifest, and when the hub is invalid', async () => {
    const file = await writeDraft('999_01_a.md');

    expect((await call('stamp', file)).code).toEqual(1);
    await record('specs-first');
    expect((await call('stamp', file)).code).toEqual(1);
    await manifest.setMode('pointer_copy', null);
    expect((await call('stamp', file)).code).toEqual(1);
    expect(stderrText()).toContain('no spec hub recorded');
  });

  it('refuses a draft with a different pointer', async () => {
    await manifest.setMode('pointer_copy', HUB);

    const file = await writeDraft('999_01_a.md', `**Spec hub:** [${OTHER_HUB}](${OTHER_HUB})\n\nBody\n`);
    const { stdout, code } = await call('stamp', file);

    expect(code).toEqual(2);
    expect(stdout).toContain('ERROR=the draft already has a different spec hub pointer');
  });

  it('takes exactly one argument', async () => {
    await manifest.setMode('pointer_copy', HUB);

    expect((await call('stamp')).code).toEqual(1);
  });
});
