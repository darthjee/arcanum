import { mkdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import {
  OTHER_HUB,
  POINTER,
  splitIssueSpecFlowDraftSetup
} from '../../../../support/factories/splitIssueSpecFlowDraftSetup.js';

describe('ArcanumSplitIssueSpecFlowDraft type', () => {
  const fixture = splitIssueSpecFlowDraftSetup();
  const { call, writeDraft, record, stderrText } = fixture;
  let manifest;

  beforeEach(() => {
    manifest = fixture.manifest;
  });

  it('records the type and stamps the pointer after the H1', async () => {
    await record('specs-first');

    const file = await writeDraft('999_01_gen.md');

    expect(await call('type', file, 'generation')).toEqual({ stdout: 'TYPE=generation\n', code: 0 });
    expect(await readFile(file, 'utf8')).toEqual(`# Title of 999_01_gen.md\n\n${POINTER}\n\nDo the thing.\n`);
    expect((await manifest.read()).types).toEqual({ '999_01_gen.md': 'generation' });
  });

  it('leaves the pointer on line 1 of the body the push sends', async () => {
    await record('specs-inline');

    const file = await writeDraft('999_01_gen.md');

    await call('type', file, 'generation');

    const [, ...afterH1] = (await readFile(file, 'utf8')).split('\n');
    const body = afterH1.slice(afterH1.indexOf('') + 1).join('\n');

    expect(body.split('\n')[0]).toEqual(POINTER);
  });

  it('accepts a bare name and a docs/agents/issues path', async () => {
    await record('specs-first');
    await writeDraft('999_01_gen.md');
    await writeDraft('999_02_enh.md');

    expect((await call('type', '999_01_gen.md', 'generation')).code).toEqual(0);
    expect((await call('type', 'docs/agents/issues/999_02_enh.md', 'enhancement')).code).toEqual(0);
    expect((await manifest.read()).types).toEqual({
      '999_01_gen.md': 'generation', '999_02_enh.md': 'enhancement'
    });
  });

  it('is idempotent: a second run leaves the draft as it was', async () => {
    await record('specs-first');

    const file = await writeDraft('999_01_gen.md');

    await call('type', file, 'generation');

    const stamped = await readFile(file, 'utf8');

    expect(await call('type', file, 'generation')).toEqual({ stdout: 'TYPE=generation\n', code: 0 });
    expect(await readFile(file, 'utf8')).toEqual(stamped);
  });

  it('can change the recorded type of a draft', async () => {
    await record('specs-first');

    const file = await writeDraft('999_01_gen.md');

    await call('type', file, 'enhancement');
    await call('type', file, 'generation');

    expect((await manifest.read()).types).toEqual({ '999_01_gen.md': 'generation' });
  });

  it('exits 2 on a different pointer, changing nothing', async () => {
    await record('specs-first');

    const file = await writeDraft('999_01_gen.md', `**Spec hub:** [${OTHER_HUB}](${OTHER_HUB})\n\nBody.\n`);
    const before = await readFile(file, 'utf8');
    const { stdout, code } = await call('type', file, 'generation');

    expect(code).toEqual(2);
    expect(stdout).toContain('ERROR=the draft already has a different spec hub pointer');
    expect(await readFile(file, 'utf8')).toEqual(before);
    expect((await manifest.read()).types).toEqual({});
  });

  it('exits 2 on a malformed pointer already in the draft', async () => {
    await record('specs-first');

    const file = await writeDraft('999_01_gen.md', '**Spec hub:** nothing\n\nBody.\n');

    expect((await call('type', file, 'generation')).code).toEqual(2);
  });

  it('ignores a pointer inside a code fence', async () => {
    await record('specs-first');

    const file = await writeDraft('999_01_gen.md', `\`\`\`\n${POINTER}\n\`\`\`\n`);

    expect((await call('type', file, 'generation')).code).toEqual(0);
    expect(await readFile(file, 'utf8')).toContain(`${POINTER}\n\n\`\`\``);
  });

  it('stamps a draft that is only an H1', async () => {
    await record('specs-first');

    const file = path.join(fixture.repoPath, 'docs/agents/issues/999_01_gen.md');

    await mkdir(path.dirname(file), { recursive: true });
    await writeFile(file, '# Only a title\n');

    expect((await call('type', file, 'generation')).code).toEqual(0);
    expect(await readFile(file, 'utf8')).toContain(POINTER);
  });

  it('rejects an unknown type, changing nothing', async () => {
    await record('specs-first');

    const file = await writeDraft('999_01_gen.md');
    const before = await readFile(file, 'utf8');
    const { stdout, code } = await call('type', file, 'bogus');

    expect(code).toEqual(2);
    expect(stdout).toContain('ERROR=invalid type');
    expect(await readFile(file, 'utf8')).toEqual(before);
  });

  it('rejects implementation in Flow A and implementation_split in Flow B', async () => {
    await record('specs-first');

    const file = await writeDraft('999_01_gen.md');
    const before = await readFile(file, 'utf8');

    expect((await call('type', file, 'implementation')).code).toEqual(2);
    expect((await call('type', file, 'implementation_split')).code).toEqual(0);

    await record('specs-inline');

    expect((await call('type', file, 'implementation_split')).code).toEqual(2);
    expect((await call('type', file, 'implementation')).code).toEqual(0);
    expect(await readFile(file, 'utf8')).not.toEqual(before);
  });

  [
    ['a path that escapes the issues folder', '../../../etc/passwd'],
    ['an absolute path outside the repo', '/etc/passwd'],
    ['a nested path', 'docs/agents/issues/sub/999_01_x.md'],
    ['another issue\'s draft', '1000_01_x.md'],
    ['a file that is not a numbered draft', 'notes.md'],
    ['the manifest itself', '999.split.json']
  ].forEach(([name, draft]) => {
    it(`rejects ${name}`, async () => {
      await record('specs-first');

      const { stdout, code } = await call('type', draft, 'generation');

      expect(code).toEqual(2);
      expect(stdout).toMatch(/^ERROR=/);
      expect((await manifest.read()).types).toEqual({});
    });
  });

  it('exits 1 when the draft does not exist', async () => {
    await record('specs-first');

    expect((await call('type', '999_01_missing.md', 'generation')).code).toEqual(1);
    expect(stderrText()).toContain('draft not found');
  });

  it('exits 1 without a recorded flow', async () => {
    const file = await writeDraft('999_01_gen.md');

    expect((await call('type', file, 'generation')).code).toEqual(1);
  });

  it('exits 1 for flow none', async () => {
    await manifest.setFlow('none');

    const file = await writeDraft('999_01_gen.md');

    expect((await call('type', file, 'generation')).code).toEqual(1);
  });

  it('exits 1 without a recorded hub', async () => {
    await manifest.setFlow('specs-first');

    const file = await writeDraft('999_01_gen.md');

    expect((await call('type', file, 'generation')).code).toEqual(1);
    expect(stderrText()).toContain('no spec hub recorded');
  });

  it('exits 1 without exactly two arguments', async () => {
    await record('specs-first');

    expect((await call('type', '999_01_gen.md')).code).toEqual(1);
  });
});
