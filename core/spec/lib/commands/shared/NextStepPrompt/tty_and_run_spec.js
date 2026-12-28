import DispatchFailure from '../../../../../lib/utils/errors/DispatchFailure.js';
import FakeTty from '../../../../support/dummies/FakeTty.js';
import { USAGE, nextStepPromptFixture } from '../../../../support/factories/nextStepPromptFixture.js';
import { captureRejection } from '../../../../support/utils/captureRejection.js';

describe('NextStepPrompt #evaluate TTY prompt', () => {
  const fixture = nextStepPromptFixture();
  const { evaluate } = fixture;

  it('falls back to chat when the TTY cannot be opened', async () => {
    fixture.tty = new FakeTty({ available: false });

    expect(await evaluate('--repo', fixture.repoPath, '--command', '/a', '--command', '/b c')).toEqual({
      stdout: 'FALLBACK=chat\nCOMMAND=/a\nCOMMAND=/b c\n',
      stderr: '',
      exitCode: 4
    });
  });

  it('defaults to /dev/tty', async () => {
    await evaluate('--repo', fixture.repoPath, '--command', '/a');

    expect(fixture.devices).toEqual(['/dev/tty']);
  });

  it('honors ARCANUM_TTY_DEVICE', async () => {
    fixture.env.ARCANUM_TTY_DEVICE = '/nonexistent/tty';
    await evaluate('--repo', fixture.repoPath, '--command', '/a');

    expect(fixture.devices).toEqual(['/nonexistent/tty']);
  });

  it('shows a single command and maps yes to exit 0', async () => {
    fixture.tty = new FakeTty({ answers: ['Y'] });

    expect(await evaluate('--repo', fixture.repoPath, '--command', '/a'))
      .toEqual({ stdout: 'CHOICE=yes\n', stderr: '', exitCode: 0 });
    expect(fixture.tty.output).toEqual('Next step: /a\nRun it now? [Y]es / [N]o / [C]hat: ');
    expect(fixture.tty.closed).toBeTrue();
  });

  it('lists several commands', async () => {
    fixture.tty = new FakeTty({ answers: ['no'] });

    expect((await evaluate('--repo', fixture.repoPath, '--command', '/a', '--command', '/b')).stdout)
      .toEqual('CHOICE=no\n');
    expect(fixture.tty.output).toEqual('Next steps:\n  /a\n  /b\nRun it now? [Y]es / [N]o / [C]hat: ');
  });

  it('maps chat to exit 3 with the chat context', async () => {
    fixture.tty = new FakeTty({ answers: ['C hat'] });

    expect(await evaluate('--repo', fixture.repoPath, '--command', '/a'))
      .toEqual({ stdout: 'CHOICE=chat\nCHAT_CONTEXT=next_step\n', stderr: '', exitCode: 3 });
  });

  it('re-prompts on an invalid answer', async () => {
    fixture.tty = new FakeTty({ answers: ['maybe', 'YES'] });

    expect((await evaluate('--repo', fixture.repoPath, '--command', '/a')).stdout).toEqual('CHOICE=yes\n');
    expect(fixture.tty.questions.length).toEqual(2);
  });

  it('exits 1 when the TTY closes before a valid answer', async () => {
    fixture.tty = new FakeTty({ answers: ['maybe'] });

    expect(await evaluate('--repo', fixture.repoPath, '--command', '/a')).toEqual({
      stdout: '',
      stderr: 'Error: /dev/tty closed before a valid answer was given.\n',
      exitCode: 1
    });
  });
});

describe('NextStepPrompt #run', () => {
  const fixture = nextStepPromptFixture();
  const { newCommand, writeRepoConfig } = fixture;

  it('returns stdout on exit 0', async () => {
    expect(await newCommand().run('--repo', fixture.repoPath, '--command', '/a', '--no-prompt')).toEqual('CHOICE=no\n');
    expect(fixture.stderr.output).toEqual('');
  });

  it('writes the stderr lines and throws a DispatchFailure on a non-zero exit', async () => {
    const error = await captureRejection(newCommand().run('--repo', fixture.repoPath));

    expect(error).toEqual(jasmine.any(DispatchFailure));
    expect(error.stdout).toEqual('');
    expect(error.exitCode).toEqual(1);
    expect(fixture.stderr.output).toEqual(`Error: at least one --command is required\n${USAGE}`);
  });

  it('carries the chat outcome as exit 3', async () => {
    fixture.tty = new FakeTty({ answers: ['c'] });
    const error = await captureRejection(newCommand().run('--repo', fixture.repoPath, '--command', '/a'));

    expect(error.stdout).toEqual('CHOICE=chat\nCHAT_CONTEXT=next_step\n');
    expect(error.exitCode).toEqual(3);
  });

  it('writes the auto-continuing notice to stderr', async () => {
    await writeRepoConfig({ next_step: { auto: { skill: true } } });

    expect(await newCommand().run('--repo', fixture.repoPath, '--command', '/a', '--auto-key', 'skill'))
      .toEqual('CHOICE=yes\nAUTO=true\n');
    expect(fixture.stderr.output).toEqual('auto-continuing: /a (next_step.auto.skill=true)\n');
  });

  it('rethrows unexpected errors', async () => {
    const command = newCommand();
    spyOn(command, 'parseArgs').and.rejectWith(new Error('boom'));

    expect((await captureRejection(command.run())).message).toEqual('boom');
  });
});
