import {
  NEW_HUB, OLD_HUB, linesOf, specDialogueFixture
} from '../../../../support/factories/specDialogueFixture.js';
import { HUB, PART_A, PART_B, output } from '../../../../support/factories/specTopic.js';
import { ttyChoices } from '../../../../support/sharedExamples/noTtyOptionParity.js';

describe('SpecDialogue #run when the spec is partial', () => {
  const fixture = specDialogueFixture();
  const { discuss, noTty, commitAt, addSpec } = fixture;

  let first;
  let second;

  beforeEach(async () => {
    await addSpec();
    await fixture.repo.git('rm', '--quiet', PART_A);
    first = await commitAt('delete a', '2024-01-01T00:00:00Z');
    await fixture.repo.git('rm', '--quiet', PART_B);
    second = await commitAt('delete b', '2024-01-02T00:00:00Z');
  });

  it('offers the latest deletion commit', async () => {
    const { stdout } = await noTty('--context', 'discuss');

    expect(linesOf(stdout)).toContain(`COMMIT=${second}`);
    expect(stdout).not.toContain(first);
  });

  it('prompts again for the part still missing', async () => {
    const { stdout } = await discuss(['restore', 'abort']);

    expect(stdout).toEqual(output(
      'STATE=not_ready', 'REASON=partial', 'CHOICE=restore', `COMMIT=${second}`, `RESTORED=${PART_B}`,
      'STATE=not_ready', 'REASON=partial', 'CHOICE=abort'
    ));
  });

  it('offers the earlier commit on the second prompt', async () => {
    const { stdout } = await discuss(['restore', 'restore']);

    expect(linesOf(stdout)).toContain(`COMMIT=${first}`);
    expect(linesOf(stdout)).toContain(`RESTORED=${PART_A}`);
    expect(stdout.endsWith(output('STATE=ready', `HUB=${HUB}`, `PART=${PART_A}`, `PART=${PART_B}`))).toBeTrue();
  });
});

describe('SpecDialogue #run when the topic was renamed', () => {
  const fixture = specDialogueFixture();
  const { call, discuss, noTty, renameSpec } = fixture;

  let rename;

  beforeEach(async () => {
    rename = await renameSpec();
    fixture.body = `**Spec hub:** [${OLD_HUB}](${OLD_HUB})`;
  });

  it('offers Repoint and not Restore', async () => {
    const { tty } = await discuss(['abort']);

    expect(tty.output).toContain(`Update the pointer to \`${NEW_HUB}\``);
    expect(ttyChoices(tty.output)).toEqual(['write', 'repoint', 'proceed', 'abort', 'chat']);
  });

  it('pushes the new pointer with allowChange and re-resolves', async () => {
    spyOn(fixture.push, 'pushPointer').and.callThrough();

    const { stdout } = await discuss(['repoint']);

    expect(fixture.push.pushPointer).toHaveBeenCalledWith(fixture.repo.repoPath, '7', NEW_HUB, { allowChange: true });
    expect(fixture.body).toEqual(`**Spec hub:** [${NEW_HUB}](${NEW_HUB})`);
    expect(stdout).toEqual(output(
      'STATE=not_ready', 'REASON=missing', 'CHOICE=repoint', `PATH=${NEW_HUB}`,
      'STATE=ready', `HUB=${NEW_HUB}`
    ));
  });

  it('re-invoked with --repoint, takes the target from the evidence', async () => {
    const { stdout, tty } = await call({ args: ['7', '--context', 'discuss', '--repoint'] });

    expect(stdout).toContain(`PATH=${NEW_HUB}\n`);
    expect(tty.questions).toEqual([]);
  });

  it('rejects --restore, since a rename is not a deletion', async () => {
    const { stdout, code } = await noTty('--context', 'discuss', '--restore', rename);

    expect(code).toEqual(2);
    expect(stdout).toMatch(/^REJECTED=/);
    expect(fixture.updateIssue).not.toHaveBeenCalled();
  });

  it('prompts again when the rename target is itself not ready', async () => {
    await fixture.repo.git('rm', '--quiet', NEW_HUB);

    await fixture.repo.commit('delete new topic');
    const { stdout } = await discuss(['repoint', 'abort']);

    expect(stdout).toEqual(output(
      'STATE=not_ready', 'REASON=missing', 'CHOICE=repoint', `PATH=${NEW_HUB}`,
      'STATE=not_ready', 'REASON=missing', 'CHOICE=abort'
    ));
  });
});
