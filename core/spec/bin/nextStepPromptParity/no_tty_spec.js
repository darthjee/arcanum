import { writeFile } from 'node:fs/promises';
import path from 'node:path';
import { runPrompt } from '../../support/factories/nextStepPromptParitySetup.js';
import { createTempDir, removeTempDir } from '../../support/utils/tempDir.js';

describe('next-step-prompt parity (shell vs. native, no TTY available)', () => {
  let tempDir;
  let ttyDevice;

  beforeEach(async () => {
    tempDir = await createTempDir();
    ttyDevice = path.join(tempDir, 'missing-tty');
  });

  afterEach(async () => {
    await removeTempDir(tempDir);
  });

  describe('with a single --command', () => {
    it('prints the chat fallback and exits 4', async () => {
      const result = await runPrompt(
        ['--repo', tempDir, '--command', '/auto-fix-issue 1'],
        ttyDevice
      );

      expect(result.code).toBe(4);
      expect(result.stdout).toBe('FALLBACK=chat\nCOMMAND=/auto-fix-issue 1\n');
    });
  });

  describe('with several --command flags', () => {
    it('prints one COMMAND= line per command, in order, and exits 4', async () => {
      const result = await runPrompt(
        [
          '--repo', tempDir,
          '--command', '/auto-fix-issue 1',
          '--command', '/auto-fix-issue 2',
          '--command', '/auto-monitor-issue-pr 3'
        ],
        ttyDevice
      );

      expect(result.code).toBe(4);
      expect(result.stdout).toBe(
        'FALLBACK=chat\n' +
        'COMMAND=/auto-fix-issue 1\n' +
        'COMMAND=/auto-fix-issue 2\n' +
        'COMMAND=/auto-monitor-issue-pr 3\n'
      );
    });
  });

  describe('usage errors (validated before the TTY probe)', () => {
    it('exits 1 with empty stdout when --repo is missing', async () => {
      const result = await runPrompt(['--command', '/auto-fix-issue 1'], ttyDevice);

      expect(result.code).toBe(1);
      expect(result.stdout).toBe('');
    });

    it('exits 1 with empty stdout when --command is missing', async () => {
      const result = await runPrompt(['--repo', tempDir], ttyDevice);

      expect(result.code).toBe(1);
      expect(result.stdout).toBe('');
    });

    it('exits 1 with empty stdout when --command is empty', async () => {
      const result = await runPrompt(['--repo', tempDir, '--command', ''], ttyDevice);

      expect(result.code).toBe(1);
      expect(result.stdout).toBe('');
    });

    it('exits 1 with empty stdout when --repo is not a directory', async () => {
      const notADir = path.join(tempDir, 'a-file');

      await writeFile(notADir, 'not a directory\n');

      const result = await runPrompt(
        ['--repo', notADir, '--command', '/auto-fix-issue 1'],
        ttyDevice
      );

      expect(result.code).toBe(1);
      expect(result.stdout).toBe('');
    });

    const moreUsageErrors = {
      'when --repo is empty': () => ['--repo', '', '--command', '/x'],
      'when --repo does not exist': (dir) => ['--repo', path.join(dir, 'missing'), '--command', '/x'],
      'when --repo has no value': () => ['--command', '/x', '--repo'],
      'on an unknown argument': (dir) => ['--repo', dir, '--command', '/x', '--bogus'],
      'when --no-prompt is given with no --command': (dir) => ['--repo', dir, '--no-prompt']
    };

    Object.entries(moreUsageErrors).forEach(([label, buildArgs]) => {
      it(`exits 1 with empty stdout ${label}`, async () => {
        const result = await runPrompt(buildArgs(tempDir), ttyDevice);

        expect(result.code).toBe(1);
        expect(result.stdout).toBe('');
        expect(result.stderr).toMatch(/^Error: .*\nUsage: /);
      });
    });
  });
});
