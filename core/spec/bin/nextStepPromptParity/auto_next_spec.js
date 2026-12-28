import {
  autoConfig, nextStepPromptRepoSetup, runPrompt, writeGlobalConfig, writeLocalConfig, writeRepoConfig
} from '../../support/factories/nextStepPromptParitySetup.js';

describe('next-step-prompt parity: auto-next flags (issue #714)', () => {
  const SKILL = 'enhance-issue';
  const COMMAND = '/discuss-issue 714';
  const FALLBACK = `FALLBACK=chat\nCOMMAND=${COMMAND}\n`;
  const AUTO_OUTPUT = 'CHOICE=yes\nAUTO=true\n';
  const NOTICE = `auto-continuing: ${COMMAND} (next_step.auto.${SKILL}=true)`;

  const setup = nextStepPromptRepoSetup();

  /**
   * Run the script against the temp repo with the isolated config dir, from
   * a cwd outside the repo.
   * @param {string[]} extraArgs - arguments appended after `--repo <repo>`.
   * @returns {Promise<{stdout: string, stderr: string, code: number}>} the process result.
   */
  const run = (extraArgs) => runPrompt(
    ['--repo', setup.repo, ...extraArgs],
    setup.ttyDevice,
    { cwd: setup.tempDir, configDir: setup.configDir }
  );

  describe('--auto-key with the key enabled', () => {
    beforeEach(async () => {
      await writeRepoConfig(setup.repo, autoConfig(SKILL, true));
    });

    it('auto-continues without probing the TTY', async () => {
      const result = await run(['--command', COMMAND, '--auto-key', SKILL]);

      expect(result.code).toBe(0);
      expect(result.stdout).toBe(AUTO_OUTPUT);
      expect(result.stderr).toContain(NOTICE);
    });

    it('names only the first command in the notice', async () => {
      const result = await run([
        '--command', COMMAND,
        '--command', '/auto-plan-issue 714',
        '--auto-key', SKILL
      ]);

      expect(result.code).toBe(0);
      expect(result.stdout).toBe(AUTO_OUTPUT);
      expect(result.stderr).toContain(NOTICE);
      expect(result.stderr).not.toContain('/auto-plan-issue 714');
    });
  });

  describe('resolving the key from each tier alone', () => {
    const tiers = {
      local: () => writeLocalConfig(setup.repo, autoConfig(SKILL, true)),
      repo: () => writeRepoConfig(setup.repo, autoConfig(SKILL, true)),
      global: () => writeGlobalConfig(setup.configDir, autoConfig(SKILL, true))
    };

    Object.entries(tiers).forEach(([tier, write]) => {
      it(`auto-continues when only the ${tier} tier enables it`, async () => {
        await write();

        const result = await run(['--command', COMMAND, '--auto-key', SKILL]);

        expect(result.code).toBe(0);
        expect(result.stdout).toBe(AUTO_OUTPUT);
        expect(result.stderr).toContain(NOTICE);
      });
    });
  });

  describe('tier precedence', () => {
    it('lets local false beat repo true', async () => {
      await writeLocalConfig(setup.repo, autoConfig(SKILL, false));
      await writeRepoConfig(setup.repo, autoConfig(SKILL, true));

      const result = await run(['--command', COMMAND, '--auto-key', SKILL]);

      expect(result.code).toBe(4);
      expect(result.stdout).toBe(FALLBACK);
    });

    it('lets repo true beat global false', async () => {
      await writeRepoConfig(setup.repo, autoConfig(SKILL, true));
      await writeGlobalConfig(setup.configDir, autoConfig(SKILL, false));

      const result = await run(['--command', COMMAND, '--auto-key', SKILL]);

      expect(result.code).toBe(0);
      expect(result.stdout).toBe(AUTO_OUTPUT);
    });
  });

  describe('--auto-key with the key not enabled', () => {
    const cases = {
      'absent': null,
      'false': autoConfig(SKILL, false),
      'null': autoConfig(SKILL, null),
      'the string "true"': autoConfig(SKILL, 'true'),
      'enabled for another skill only': autoConfig('discuss-issue', true)
    };

    Object.entries(cases).forEach(([label, config]) => {
      it(`keeps today's fallback when the key is ${label}`, async () => {
        if (config) {
          await writeRepoConfig(setup.repo, config);
        }

        const result = await run(['--command', COMMAND, '--auto-key', SKILL]);

        expect(result.code).toBe(4);
        expect(result.stdout).toBe(FALLBACK);
        expect(result.stdout).not.toContain('AUTO=');
        expect(result.stderr).not.toContain('auto-continuing');
      });
    });
  });

  describe('every tier and value', () => {
    const writers = {
      local: (content) => writeLocalConfig(setup.repo, content),
      repo: (content) => writeRepoConfig(setup.repo, content),
      global: (content) => writeGlobalConfig(setup.configDir, content)
    };
    const values = { 'true': true, 'false': false, 'the string "true"': 'true', 'absent': undefined };

    Object.entries(writers).forEach(([tier, write]) => {
      Object.entries(values).forEach(([label, value]) => {
        it(`matches when the ${tier} tier holds ${label}, with and without --no-prompt`, async () => {
          if (value !== undefined) {
            await write(autoConfig(SKILL, value));
          }

          const prompted = await run(['--command', COMMAND, '--auto-key', SKILL]);
          const silent = await run(['--command', COMMAND, '--auto-key', SKILL, '--no-prompt']);

          if (value === true) {
            expect(prompted).toEqual({ stdout: AUTO_OUTPUT, stderr: `${NOTICE}\n`, code: 0 });
            expect(silent).toEqual({ stdout: AUTO_OUTPUT, stderr: `${NOTICE}\n`, code: 0 });
          } else {
            expect(prompted).toEqual({ stdout: FALLBACK, stderr: '', code: 4 });
            expect(silent).toEqual({ stdout: 'CHOICE=no\n', stderr: '', code: 0 });
          }
        });
      });
    });
  });

  describe('--no-prompt', () => {
    it('answers CHOICE=no without --auto-key', async () => {
      const result = await run(['--command', COMMAND, '--no-prompt']);

      expect(result.code).toBe(0);
      expect(result.stdout).toBe('CHOICE=no\n');
    });

    it('answers CHOICE=no when --auto-key is not enabled', async () => {
      const result = await run(['--command', COMMAND, '--auto-key', SKILL, '--no-prompt']);

      expect(result.code).toBe(0);
      expect(result.stdout).toBe('CHOICE=no\n');
    });

    it('auto-continues when --auto-key is enabled', async () => {
      await writeRepoConfig(setup.repo, autoConfig(SKILL, true));

      const result = await run(['--command', COMMAND, '--auto-key', SKILL, '--no-prompt']);

      expect(result.code).toBe(0);
      expect(result.stdout).toBe(AUTO_OUTPUT);
      expect(result.stderr).toContain(NOTICE);
    });
  });

  describe('usage errors', () => {
    beforeEach(async () => {
      await writeRepoConfig(setup.repo, autoConfig(SKILL, true));
    });

    it('exits 1 with empty stdout when --auto-key has no value', async () => {
      const result = await run(['--command', COMMAND, '--auto-key']);

      expect(result.code).toBe(1);
      expect(result.stdout).toBe('');
    });

    it('exits 1 with empty stdout when --auto-key is empty', async () => {
      const result = await run(['--command', COMMAND, '--auto-key', '']);

      expect(result.code).toBe(1);
      expect(result.stdout).toBe('');
    });

    it('validates arguments before reading config', async () => {
      const result = await run(['--command', COMMAND, '--auto-key', SKILL, '--bogus']);

      expect(result.code).toBe(1);
      expect(result.stdout).toBe('');
    });
  });
});
