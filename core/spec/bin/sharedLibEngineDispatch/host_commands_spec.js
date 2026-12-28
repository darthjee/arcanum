import { readFile, realpath, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { LIB_DIR, ROUTING_SUITE } from '../../support/factories/sharedLibDispatchSetup.js';
import { itRoutesWithInvocationLog } from '../../support/sharedExamples/invocationLogRouting.js';
import { seedEngineMode } from '../../support/utils/engineMode.js';
import { createGitFixtureRepo } from '../../support/utils/gitFixtureRepo.js';
import { runCommand } from '../../support/utils/runCommand.js';
import { createTempDir, removeTempDir } from '../../support/utils/tempDir.js';

// Routing of the permission_grant.sh and next_step_prompt.sh shims.

// Issue #753: permission_grant.sh's `add` declares
// `--path-arg=2:rw-mkdir` on <file>. A repo-relative target needs no
// extra mount; an out-of-repo target whose parent does not exist yet
// gets that parent created on the host and mounted read-write, so the
// pattern lands there in every mode.
const SETTINGS_PATTERN = 'Bash(make test:*)';
const PERMISSION_GRANT_SHIM = path.join(LIB_DIR, 'permission_grant.sh');

/**
 * @param {string} file - the settings file to read.
 * @returns {Promise<object>} its parsed JSON.
 */
const readSettings = async (file) => JSON.parse(await readFile(file, 'utf8'));

itRoutesWithInvocationLog(`${ROUTING_SUITE} permission_grant.sh add (repo-relative target)`, PERMISSION_GRANT_SHIM, {
  command: 'permission-grant-add',
  prepare: async ({ repoPath }) => ({ args: [repoPath, 'add', '.claude/settings.json', SETTINGS_PATTERN] }),
  check: async (result, { repoPath }) => {
    expect(result).toEqual({ stdout: '', stderr: '', code: 0 });
    expect((await readSettings(path.join(repoPath, '.claude', 'settings.json'))).permissions.allow)
      .toEqual([SETTINGS_PATTERN]);
  },
  dockerArgs: ({ repoPath }) => [repoPath, '.claude/settings.json', SETTINGS_PATTERN]
});

describe(`${ROUTING_SUITE} permission_grant.sh add (out-of-repo target, missing parent)`, () => {
  let outsideDir;
  let target;

  itRoutesWithInvocationLog('permission_grant.sh add', PERMISSION_GRANT_SHIM, {
    command: 'permission-grant-add',
    prepare: async ({ repoPath }) => {
      outsideDir = await realpath(await createTempDir('arcanum-core-permission-grant-outside-'));
      target = path.join(outsideDir, 'new-dir', 'settings.json');

      return {
        args: [repoPath, 'add', target, SETTINGS_PATTERN],
        cleanup: () => removeTempDir(outsideDir)
      };
    },
    check: async (result) => {
      expect(result).toEqual({ stdout: '', stderr: '', code: 0 });
      expect((await readSettings(target)).permissions.allow).toEqual([SETTINGS_PATTERN]);
    },
    dockerArgs: ({ repoPath }) => [repoPath, target, SETTINGS_PATTERN],
    dockerMounts: () => [`${path.dirname(target)}:${path.dirname(target)}`]
  });
});

// Issue #760: next_step_prompt.sh is `host-only` — under
// engine.mode=docker it runs native on the host (logged, no `docker`
// call, no fallback warning), keeping the host's /dev/tty. Its shim
// forwards CLAUDE_CONFIG_DIR/HOME and ARCANUM_TTY_DEVICE to the native
// side: the no-TTY case would hang or answer differently without the
// latter, and the auto-key case reads the global tier through the former.
describe(`${ROUTING_SUITE} next_step_prompt.sh (host-only)`, () => {
  const NEXT_STEP_SHIM = path.join(LIB_DIR, 'next_step_prompt.sh');

  itRoutesWithInvocationLog('next_step_prompt.sh (no TTY)', NEXT_STEP_SHIM, {
    command: 'next-step-prompt',
    hostOnly: true,
    prepare: async ({ repoPath }) => ({
      args: ['--repo', repoPath, '--command', '/auto-fix-issue 1', '--command', '/auto-fix-issue 2'],
      env: { ARCANUM_TTY_DEVICE: path.join(repoPath, 'missing-tty') }
    }),
    check: (result) => {
      expect(result).toEqual({
        stdout: 'FALLBACK=chat\nCOMMAND=/auto-fix-issue 1\nCOMMAND=/auto-fix-issue 2\n',
        stderr: '',
        code: 4
      });
    }
  });

  itRoutesWithInvocationLog('next_step_prompt.sh (auto key set in the global tier)', NEXT_STEP_SHIM, {
    command: 'next-step-prompt',
    hostOnly: true,
    prepare: async ({ repoPath, configDir }) => {
      await writeFile(
        path.join(configDir, 'arcanum-config.json'),
        JSON.stringify({ next_step: { auto: { 'discuss-issue': true } } })
      );

      return {
        args: ['--repo', repoPath, '--command', '/auto-plan-issue 9', '--auto-key', 'discuss-issue'],
        env: { ARCANUM_TTY_DEVICE: path.join(repoPath, 'missing-tty') }
      };
    },
    check: (result) => {
      expect(result).toEqual({
        stdout: 'CHOICE=yes\nAUTO=true\n',
        stderr: 'auto-continuing: /auto-plan-issue 9 (next_step.auto.discuss-issue=true)\n',
        code: 0
      });
    }
  });

  ['shell', 'native', 'docker'].forEach((mode) => {
    it(`keeps the shell usage error with no --repo when engine.mode=${mode}`, async () => {
      const repo = await createGitFixtureRepo();

      try {
        await seedEngineMode(repo, mode);

        const result = await runCommand([NEXT_STEP_SHIM, '--command', '/x'], repo.repoPath);

        expect(result.code).toEqual(1);
        expect(result.stdout).toEqual('');
        expect(result.stderr).toEqual(
          'Error: --repo is required\n' +
          `Usage: ${path.join(LIB_DIR, 'next_step_prompt_shell.sh')} --repo <repo_path> --command "<command>" ` +
          '[--command "<command>"]... [--auto-key <skill>] [--no-prompt]\n'
        );
      } finally {
        await repo.cleanup();
      }
    });
  });
});
