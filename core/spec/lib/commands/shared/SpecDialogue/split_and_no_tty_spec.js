import {
  NEW_HUB, OLD_HUB, linesOf, specDialogueFixture
} from '../../../../support/factories/specDialogueFixture.js';
import {
  HUB, PART_A, PART_B, HUB_CONTENT, POINTER, output
} from '../../../../support/factories/specTopic.js';
import { fallbackOptions, ttyChoices } from '../../../../support/sharedExamples/noTtyOptionParity.js';

describe('SpecDialogue #run in the split context', () => {
  const fixture = specDialogueFixture();
  const { call, noTty, addThenDeleteSpec } = fixture;

  beforeEach(async () => {
    await addThenDeleteSpec();
  });

  it('labels proceed as a normal split and returns normal_split', async () => {
    const { stdout, tty } = await call({ answers: ['normal_split'], args: ['7', '--context', 'split'] });

    expect(stdout).toEqual(output('STATE=not_ready', 'REASON=missing', 'CHOICE=normal_split'));
    expect(ttyChoices(tty.output)).toEqual(['write', 'restore', 'normal_split', 'abort', 'chat']);
    expect(tty.output).toContain('Run a normal split instead');
  });

  it('shows the anomaly menu with the flag and no pointer', async () => {
    fixture.body = '## Context\n';

    const { stdout, tty } = await call({
      answers: ['abort'], args: ['7', '--context', 'split', '--implementation-split']
    });

    expect(stdout).toEqual(output('STATE=none', 'CHOICE=abort'));
    expect(ttyChoices(tty.output)).toEqual(['add_pointer', 'normal_split', 'abort', 'chat']);
  });

  it('adds the pointer without allowChange, then re-resolves', async () => {
    fixture.body = '# Title\n\n## Context\n';
    await fixture.repo.write(HUB, HUB_CONTENT);
    await fixture.repo.write(PART_A);
    await fixture.repo.write(PART_B);
    spyOn(fixture.push, 'pushPointer').and.callThrough();

    const { stdout } = await call({
      answers: ['add_pointer', HUB], args: ['7', '--context', 'split', '--implementation-split']
    });

    expect(fixture.push.pushPointer).toHaveBeenCalledWith(fixture.repo.repoPath, '7', HUB, { allowChange: false });
    expect(fixture.body).toEqual(`# Title\n\n${POINTER}\n\n## Context\n`);
    expect(stdout).toEqual(output(
      'STATE=none', 'CHOICE=add_pointer', `PATH=${HUB}`,
      'STATE=ready', `HUB=${HUB}`, `PART=${PART_A}`, `PART=${PART_B}`
    ));
  });

  it('--add-pointer-path pushes without prompting, and rejects a bad path with exit 2', async () => {
    fixture.body = '## Context\n';

    const bad = await noTty('--context', 'split', '--implementation-split', '--add-pointer-path', 'nope');
    const good = await noTty('--context', 'split', '--implementation-split', '--add-pointer-path', HUB);

    expect(bad.code).toEqual(2);
    expect(good.code).toEqual(4);
    expect(good.stdout.startsWith('FALLBACK=chat\nSTATE=not_ready\nREASON=missing\n')).toBeTrue();
    expect(fixture.updateIssue).toHaveBeenCalledTimes(1);
    expect(fixture.body).toContain(POINTER);
  });

  it('rejects --implementation-split outside the split context', async () => {
    const { code } = await noTty('--context', 'plan', '--implementation-split');

    expect(code).toEqual(1);
  });
});

describe('SpecDialogue #run without a TTY', () => {
  const fixture = specDialogueFixture();
  const { noTty, addThenDeleteSpec, renameSpec } = fixture;

  it('exits 4 with the message, the commit and the options', async () => {
    const deletion = await addThenDeleteSpec();
    const { stdout, code, tty } = await noTty('--context', 'discuss');

    expect(code).toEqual(4);
    expect(tty.questions).toEqual([]);
    expect(stdout).toEqual(output(
      'FALLBACK=chat', 'STATE=not_ready', 'REASON=missing',
      `MESSAGE=the issue declares a spec at \`${HUB}\` and it was deleted in \`${deletion.slice(0, 7)}\``,
      `COMMIT=${deletion}`,
      'OPTION=write', 'OPTION=restore', 'OPTION=proceed', 'OPTION=abort', 'OPTION=chat'
    ));
  });

  it('reports the rename target as PATH and the fold footer as a message line', async () => {
    await renameSpec();
    fixture.body = `**Spec hub:** [${OLD_HUB}](${OLD_HUB})`;

    const { stdout } = await noTty('--context', 'discuss');

    expect(linesOf(stdout)).toContain(`PATH=${NEW_HUB}`);
    expect(linesOf(stdout)).not.toContain('OPTION=restore');
  });

  it('adds the fold provenance footer as its own MESSAGE line', async () => {
    await fixture.repo.write('docs/agents/folded.md', `> Folded from spec \`${HUB}\` by #12.\n`);
    await fixture.repo.commit('fold');

    const { stdout } = await noTty('--context', 'discuss');

    expect(linesOf(stdout)).toContain(`MESSAGE=> Folded from spec \`${HUB}\` by #12.`);
    expect(linesOf(stdout).filter((line) => line.startsWith('MESSAGE=')).length).toEqual(2);
  });

  it('reports the anomaly menu', async () => {
    fixture.body = '## Context\n';

    const { stdout, code } = await noTty('--context', 'split', '--implementation-split');

    expect(code).toEqual(4);
    expect(stdout).toMatch(/^FALLBACK=chat\nSTATE=none\nMESSAGE=/);
    expect(fallbackOptions(stdout)).toEqual(['add_pointer', 'normal_split', 'abort', 'chat']);
  });
});
