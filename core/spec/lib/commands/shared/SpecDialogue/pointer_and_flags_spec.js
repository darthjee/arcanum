import { ESC, linesOf, specDialogueFixture } from '../../../../support/factories/specDialogueFixture.js';
import { HUB, PART_A, PART_B, POINTER, output } from '../../../../support/factories/specTopic.js';
import { ttyChoices } from '../../../../support/sharedExamples/noTtyOptionParity.js';

describe('SpecDialogue #run when the pointer is invalid', () => {
  const fixture = specDialogueFixture();
  const { discuss, addSpec } = fixture;

  beforeEach(() => {
    fixture.body = '# Title\n\n**Spec hub:** nothing useful\n\n## Context\n';
  });

  it('offers Fix and not Write', async () => {
    const { tty } = await discuss(['abort']);

    expect(ttyChoices(tty.output)).toEqual(['fix', 'proceed', 'abort', 'chat']);
    expect(tty.output).toContain('the issue declares a spec at `nothing useful` and it is invalid: the pointer is not a single Markdown link');
  });

  it('re-asks a rejected path without a cap, and writes none of them', async () => {
    await addSpec();

    const rejected = ['nope', '../x', 'docs/agents/specs/UP.md', ''].concat(Array.from({ length: 10 }, (_, i) => `bad-${i}`));
    const { stdout, tty } = await discuss(['fix', ...rejected, HUB]);

    expect(stdout.startsWith(output('STATE=not_ready', 'REASON=invalid', 'CHOICE=fix', `PATH=${HUB}`))).toBeTrue();
    expect(tty.output.match(/Rejected:/g).length).toEqual(rejected.length);
    expect(fixture.updateIssue).toHaveBeenCalledTimes(1);
  });

  it('pushes a valid path with allowChange and re-resolves', async () => {
    await addSpec();
    spyOn(fixture.push, 'pushPointer').and.callThrough();

    const { stdout } = await discuss(['fix', HUB]);

    expect(fixture.push.pushPointer).toHaveBeenCalledWith(fixture.repo.repoPath, '7', HUB, { allowChange: true });
    expect(fixture.body).toEqual(`# Title\n\n${POINTER}\n\n## Context\n`);
    expect(stdout).toEqual(output(
      'STATE=not_ready', 'REASON=invalid', 'CHOICE=fix', `PATH=${HUB}`,
      'STATE=ready', `HUB=${HUB}`, `PART=${PART_A}`, `PART=${PART_B}`
    ));
  });

  it('offers Write once the fixed path is valid but absent', async () => {
    const { stdout } = await discuss(['fix', HUB, 'write']);

    expect(stdout).toEqual(output(
      'STATE=not_ready', 'REASON=invalid', 'CHOICE=fix', `PATH=${HUB}`,
      'STATE=not_ready', 'REASON=missing', 'CHOICE=write', `PATH=${HUB}`
    ));
  });

  it('gives CHOICE=abort when the TTY closes while the path is asked', async () => {
    const { stdout, code } = await discuss(['fix']);

    expect(stdout).toEqual(output('STATE=not_ready', 'REASON=invalid', 'CHOICE=abort'));
    expect(code).toEqual(0);
    expect(fixture.updateIssue).not.toHaveBeenCalled();
  });
});

describe('SpecDialogue #run re-invocation flags', () => {
  const fixture = specDialogueFixture();
  const { call, noTty, addSpec, addThenDeleteSpec } = fixture;

  it('--fix-path with a good path pushes and resolves', async () => {
    fixture.body = '**Spec hub:** nothing\n';
    await addSpec();

    const { stdout, tty } = await call({ args: ['7', '--context', 'plan', '--fix-path', HUB] });

    expect(stdout.startsWith(output('STATE=not_ready', 'REASON=invalid', 'CHOICE=fix', `PATH=${HUB}`))).toBeTrue();
    expect(tty.questions).toEqual([]);
  });

  it('--fix-path with a bad path exits 2 and pushes nothing', async () => {
    fixture.body = '**Spec hub:** nothing\n';

    const { stdout, code } = await noTty('--context', 'plan', '--fix-path', 'docs/other.md');

    expect(code).toEqual(2);
    expect(stdout).toMatch(/^REJECTED=.*docs\/other\.md/);
    expect(fixture.updateIssue).not.toHaveBeenCalled();
  });

  it('--fix-path outside the invalid reason exits 2', async () => {
    const { stdout, code } = await noTty('--context', 'plan', '--fix-path', HUB);

    expect(code).toEqual(2);
    expect(stdout).toMatch(/^REJECTED=/);
  });

  it('--restore with a sha not in the evidence exits 2', async () => {
    await addThenDeleteSpec();

    const { stdout, code } = await noTty('--context', 'discuss', '--restore', 'a'.repeat(40));

    expect(code).toEqual(2);
    expect(stdout).toMatch(/^REJECTED=/);
  });

  it('--repoint without renamed_to exits 2', async () => {
    await addThenDeleteSpec();

    const { stdout, code } = await noTty('--context', 'discuss', '--repoint');

    expect(code).toEqual(2);
    expect(stdout).toMatch(/^REJECTED=/);
  });

  it('--add-pointer-path outside the anomaly exits 2', async () => {
    const { stdout, code } = await noTty('--context', 'split', '--add-pointer-path', HUB);

    expect(code).toEqual(2);
    expect(stdout).toMatch(/^REJECTED=/);
  });

  it('an action flag on a ready spec exits 2', async () => {
    await addSpec();

    const { code } = await noTty('--context', 'discuss', '--repoint');

    expect(code).toEqual(2);
  });

  it('prints a rejected path without its control characters', async () => {
    fixture.body = '**Spec hub:** nothing\n';

    const { stdout } = await noTty('--context', 'plan', '--fix-path', `x${ESC}[31mred`);

    expect(stdout).not.toContain(ESC);
    expect(stdout).toContain('x[31mred');
  });

  it('exits 4 after a restore that leaves the spec not ready, keeping RESTORED', async () => {
    const deletion = await addThenDeleteSpec();

    await fixture.repo.write(HUB, '# Spec\n\n## Parts\n\n- [a](a.md)\n- [c](c.md)\n');
    await fixture.repo.git('add', '--all');

    const { stdout, code } = await noTty('--context', 'discuss', '--restore', deletion);

    expect(code).toEqual(4);
    expect(stdout.startsWith('FALLBACK=chat\n')).toBeTrue();
    expect(linesOf(stdout)).toContain(`RESTORED=${PART_A}`);
  });
});
