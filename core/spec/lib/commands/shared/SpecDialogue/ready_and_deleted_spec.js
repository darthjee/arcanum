import { readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { linesOf, specDialogueFixture } from '../../../../support/factories/specDialogueFixture.js';
import { HUB, PART_A, PART_B, HUB_CONTENT, output } from '../../../../support/factories/specTopic.js';
import { ttyChoices } from '../../../../support/sharedExamples/noTtyOptionParity.js';

describe('SpecDialogue #run when nothing needs deciding', () => {
  const fixture = specDialogueFixture();
  const { call, discuss, addSpec } = fixture;

  it('prints STATE=none for a body without a pointer, without opening the TTY', async () => {
    fixture.body = '## Context\n';

    const { stdout, code, tty } = await discuss([]);

    expect(stdout).toEqual(output('STATE=none'));
    expect(code).toEqual(0);
    expect(tty.questions).toEqual([]);
    expect(tty.output).toEqual('');
  });

  it('prints the hub and the parts in order when ready', async () => {
    await addSpec();

    const { stdout, code, tty } = await discuss([]);

    expect(stdout).toEqual(output('STATE=ready', `HUB=${HUB}`, `PART=${PART_A}`, `PART=${PART_B}`));
    expect(code).toEqual(0);
    expect(tty.questions).toEqual([]);
  });

  it('fetches the live body of the issue from the target repo', async () => {
    await discuss([]);

    expect(fixture.issueClientFactory.issueClient).toHaveBeenCalledWith(fixture.repo.repoPath);
    expect(fixture.getIssue).toHaveBeenCalledWith('7');
  });

  it('prints STATE=none for a pointer-less issue in the split context without the flag', async () => {
    fixture.body = '## Context\n';

    const { stdout, tty } = await call({ args: ['7', '--context', 'split'] });

    expect(stdout).toEqual(output('STATE=none'));
    expect(tty.questions).toEqual([]);
  });
});

describe('SpecDialogue #run when the spec was deleted (acceptance 5)', () => {
  const fixture = specDialogueFixture();
  const { call, discuss, addThenDeleteSpec } = fixture;

  let deletion;

  beforeEach(async () => {
    deletion = await addThenDeleteSpec();
  });

  it('offers Restore with the deletion commit', async () => {
    const { tty } = await discuss(['abort']);

    expect(tty.output).toContain(`the issue declares a spec at \`${HUB}\` and it was deleted in \`${deletion.slice(0, 7)}\``);
    expect(tty.output).toContain(`Restore from \`${deletion.slice(0, 7)}\``);
    expect(ttyChoices(tty.output)).toEqual(['write', 'restore', 'proceed', 'abort', 'chat']);
  });

  it('restores only the absent files, reports them, and re-resolves to ready', async () => {
    const { stdout, code } = await discuss(['restore']);

    expect(code).toEqual(0);
    expect(stdout).toEqual(output(
      'STATE=not_ready', 'REASON=missing', 'CHOICE=restore', `COMMIT=${deletion}`,
      `RESTORED=${PART_A}`, `RESTORED=${PART_B}`, `RESTORED=${HUB}`,
      'STATE=ready', `HUB=${HUB}`, `PART=${PART_A}`, `PART=${PART_B}`
    ));
    expect(await readFile(path.join(fixture.repo.repoPath, HUB), 'utf8')).toEqual(HUB_CONTENT);
  });

  it('never overwrites a target path that already exists', async () => {
    await fixture.repo.write(PART_A, 'local edit\n');

    const { stdout } = await discuss(['restore']);

    expect(linesOf(stdout)).toContain(`RESTORED=${HUB}`);
    expect(linesOf(stdout)).toContain(`RESTORED=${PART_B}`);
    expect(linesOf(stdout)).not.toContain(`RESTORED=${PART_A}`);
    expect(await readFile(path.join(fixture.repo.repoPath, PART_A), 'utf8')).toEqual('local edit\n');
  });

  it('offers Write with the hub path', async () => {
    const { stdout } = await discuss(['write']);

    expect(stdout).toEqual(output('STATE=not_ready', 'REASON=missing', 'CHOICE=write', `PATH=${HUB}`));
  });

  it('does not touch the issue for proceed or abort', async () => {
    const proceed = await discuss(['proceed']);
    const abort = await discuss(['abort']);

    expect(proceed.stdout).toEqual(output('STATE=not_ready', 'REASON=missing', 'CHOICE=proceed'));
    expect(abort.stdout).toEqual(output('STATE=not_ready', 'REASON=missing', 'CHOICE=abort'));
    expect(fixture.updateIssue).not.toHaveBeenCalled();
  });

  it('accepts a menu number and a name, and re-asks on anything else', async () => {
    const { stdout, tty } = await discuss(['9', 'nonsense', '4']);

    expect(stdout).toEqual(output('STATE=not_ready', 'REASON=missing', 'CHOICE=abort'));
    expect(tty.questions.length).toEqual(3);
  });

  it('a chat answer exits 3 with only the choice', async () => {
    const { stdout, code } = await discuss(['chat']);

    expect(stdout).toEqual(output('CHOICE=chat'));
    expect(code).toEqual(3);
  });

  it('re-invoked with --restore, restores without prompting', async () => {
    const { stdout, tty } = await call({ args: ['7', '--context', 'discuss', '--restore', deletion] });

    expect(stdout).toContain('CHOICE=restore\n');
    expect(stdout).toContain('STATE=ready\n');
    expect(tty.questions).toEqual([]);
  });
});

describe('SpecDialogue', () => {
  const fixture = specDialogueFixture();
  const { discuss, addThenDeleteSpec } = fixture;

  it('does not write the hub file of a restore when only proceed is chosen', async () => {
    await addThenDeleteSpec();
    await writeFile(path.join(fixture.repo.repoPath, 'untouched.txt'), 'x');

    await discuss(['proceed']);

    expect(await fixture.repo.git('status', '--porcelain')).toEqual('?? untouched.txt\n');
  });
});
