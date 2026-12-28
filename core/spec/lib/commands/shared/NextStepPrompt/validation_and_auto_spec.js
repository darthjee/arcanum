import { writeFile } from 'node:fs/promises';
import path from 'node:path';
import NextStepPrompt from '../../../../../lib/commands/shared/NextStepPrompt.js';
import { USAGE, nextStepPromptFixture } from '../../../../support/factories/nextStepPromptFixture.js';

describe('NextStepPrompt #evaluate argument validation', () => {
  const fixture = nextStepPromptFixture();
  const { evaluate } = fixture;

  const usageError = (message) => ({ stdout: '', stderr: `Error: ${message}\n${USAGE}`, exitCode: 1 });

  it('rejects a missing --repo', async () => {
    expect(await evaluate('--command', '/x')).toEqual(usageError('--repo is required'));
  });

  it('rejects an empty --repo', async () => {
    expect(await evaluate('--repo', '', '--command', '/x')).toEqual(usageError('--repo is required'));
  });

  it('rejects a non-directory --repo', async () => {
    const missing = path.join(fixture.repoPath, 'missing');

    expect(await evaluate('--repo', missing, '--command', '/x'))
      .toEqual(usageError(`--repo '${missing}' is not a directory`));
  });

  it('rejects no --command', async () => {
    expect(await evaluate('--repo', fixture.repoPath)).toEqual(usageError('at least one --command is required'));
  });

  it('rejects an empty --command', async () => {
    expect(await evaluate('--repo', fixture.repoPath, '--command', ''))
      .toEqual(usageError('--command must not be empty'));
  });

  it('rejects an empty --auto-key', async () => {
    expect(await evaluate('--repo', fixture.repoPath, '--command', '/x', '--auto-key', ''))
      .toEqual(usageError('--auto-key must not be empty'));
  });

  it('rejects a flag with no value', async () => {
    expect(await evaluate('--repo', fixture.repoPath, '--command')).toEqual(usageError('--command requires a value'));
  });

  it('rejects an unknown argument before the presence checks', async () => {
    expect(await evaluate('--bogus')).toEqual(usageError('unknown argument \'--bogus\''));
  });

  it('never probes the TTY on a usage error', async () => {
    await evaluate('--repo', fixture.repoPath);

    expect(fixture.devices).toEqual([]);
  });
});

describe('NextStepPrompt #evaluate auto mode', () => {
  const fixture = nextStepPromptFixture();
  const { evaluate, writeRepoConfig } = fixture;

  const args = () => ['--repo', fixture.repoPath, '--command', '/first', '--command', '/second', '--auto-key', 'skill'];

  it('auto-continues when next_step.auto.<skill> is true', async () => {
    await writeRepoConfig({ next_step: { auto: { skill: true } } });

    expect(await evaluate(...args(), '--no-prompt')).toEqual({
      stdout: 'CHOICE=yes\nAUTO=true\n',
      stderr: 'auto-continuing: /first (next_step.auto.skill=true)\n',
      exitCode: 0
    });
    expect(fixture.devices).toEqual([]);
  });

  it('reads the global tier', async () => {
    await writeFile(path.join(fixture.globalDir, 'arcanum-config.json'), JSON.stringify({ next_step: { auto: { skill: true } } }));

    expect((await evaluate(...args())).stdout).toEqual('CHOICE=yes\nAUTO=true\n');
  });

  it('resolves a relative --repo against the cwd', async () => {
    await writeRepoConfig({ next_step: { auto: { skill: true } } });
    const relative = path.relative(process.cwd(), fixture.repoPath);

    expect((await evaluate('--repo', relative, '--command', '/x', '--auto-key', 'skill')).stdout)
      .toEqual('CHOICE=yes\nAUTO=true\n');
  });

  it('treats the string "true" as disabled', async () => {
    await writeRepoConfig({ next_step: { auto: { skill: 'true' } } });

    expect(await evaluate(...args(), '--no-prompt')).toEqual({ stdout: 'CHOICE=no\n', stderr: '', exitCode: 0 });
  });

  it('treats an absent key as disabled', async () => {
    expect(await evaluate(...args(), '--no-prompt')).toEqual({ stdout: 'CHOICE=no\n', stderr: '', exitCode: 0 });
  });

  it('treats a config read failure as disabled', async () => {
    const command = new NextStepPrompt({
      env: fixture.env,
      configChain: { read: () => Promise.reject(new Error('boom')) },
      ttyFactory: () => fixture.tty,
      stderr: fixture.stderr
    });

    expect(await command.evaluate([...args(), '--no-prompt']))
      .toEqual({ stdout: 'CHOICE=no\n', stderr: '', exitCode: 0 });
  });
});
