import { mkdir, readFile, realpath, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { expectRepoMountOnlyRun } from '../../support/factories/engineDispatchDockerSetup.js';
import { SCRIPTS_DIR } from '../../support/factories/monitorIssuesParitySetup.js';
import { itRoutesEngineDispatch } from '../../support/sharedExamples/engineDispatchRouting.js';
import { itRoutesWithInvocationLog } from '../../support/sharedExamples/invocationLogRouting.js';
import { seedEngineMode } from '../../support/utils/engineMode.js';
import { createTempDir, removeTempDir } from '../../support/utils/tempDir.js';

/**
 * @param {string} repoPath - the fixture repo.
 * @returns {string} its shared repo config file, whose `.monitor-issues`
 *   namespace holds the monitor-issues keys (issue #776).
 */
function monitorConfigFile(repoPath) {
  return path.join(repoPath, '.claude', 'configuration', 'arcanum-repo-config.json');
}

/**
 * @param {string} repoPath - the fixture repo.
 * @returns {string} its rewrite queue file.
 */
function rewriteQueueFile(repoPath) {
  return path.join(repoPath, '.claude', 'state', 'monitor-issues-rewrite-queue.json');
}

// Routing test for the real monitor-issues engine_dispatch shims (issue
// #586): one command of each family (config.sh, rewrite_queue.sh,
// github.sh, monitor_issues.sh — the latter two in monitor_issues_spec.js)
// under engine.mode=shell and engine.mode=native, via a scenario whose
// observable outcome differs between the two implementations — e.g.
// native usage errors carry core/bin/arcanum's `arcanum: ` stderr prefix.
//
// Docker batch 1 (issue #745): the config.sh and rewrite_queue.sh
// usage-error cases also run under engine.mode=docker (a passthrough
// fake `docker`), and every config.sh/rewrite_queue.sh subcommand gets a
// success case proven through core/bin/arcanum's invocation log, whose
// docker run carries only the repo mount and no extra env.
describe('monitor-issues engine_dispatch routing (via the real shims)', () => {
  describe('usage errors', () => {
    let realRepoPath;

    /**
     * Seeds `engine.mode` and records the repo's real path (the shims
     * dispatch with `$PWD`). An empty `CLAUDE_CONFIG_DIR` keeps this
     * machine's global config (e.g. a docker log mount) out.
     * @param {{repoPath: string}} repo - the fixture repo.
     * @param {string} mode - the engine mode.
     * @param {string[]} args - the shim's arguments.
     * @returns {Promise<object>} the `prepare` result.
     */
    async function prepareUsageError(repo, mode, args) {
      const configDir = await createTempDir('arcanum-core-monitor-issues-global-');

      realRepoPath = await realpath(repo.repoPath);
      await seedEngineMode(repo, mode);

      return {
        args,
        env: { ...process.env, CLAUDE_CONFIG_DIR: configDir },
        cleanup: () => removeTempDir(configDir)
      };
    }

    itRoutesEngineDispatch(
      'config.sh get (missing key)',
      path.join(SCRIPTS_DIR, 'config.sh'),
      (repo, mode) => prepareUsageError(repo, mode, ['get']),
      {
        shell: (result) => {
          expect(result.code).toEqual(1);
          expect(result.stderr).toEqual('Error: get requires a key\n');
        },
        native: (result) => {
          expect(result.code).toEqual(1);
          expect(result.stderr).toContain('arcanum: Error: get requires a key');
        },
        docker: (result, calls) => {
          expect(result.code).toEqual(1);
          expect(result.stdout).toEqual('');
          expect(result.stderr).toContain('arcanum: Error: get requires a key');
          expectRepoMountOnlyRun(calls, realRepoPath, ['monitor-issues-config-get', realRepoPath]);
        }
      }
    );

    itRoutesEngineDispatch(
      'rewrite_queue.sh push (missing id)',
      path.join(SCRIPTS_DIR, 'rewrite_queue.sh'),
      (repo, mode) => prepareUsageError(repo, mode, ['push']),
      {
        shell: (result) => {
          expect(result.code).toEqual(1);
          expect(result.stderr).toEqual('Error: push requires an ID\n');
        },
        native: (result) => {
          expect(result.code).toEqual(1);
          expect(result.stderr).toContain('arcanum: Error: push requires an ID');
        },
        docker: (result, calls) => {
          expect(result.code).toEqual(1);
          expect(result.stdout).toEqual('');
          expect(result.stderr).toContain('arcanum: Error: push requires an ID');
          expectRepoMountOnlyRun(calls, realRepoPath, ['monitor-issues-rewrite-queue-push', realRepoPath]);
        }
      }
    );
  });

  describe('config.sh (docker batch 1)', () => {
    const CONFIG_CASES = [
      { sub: 'get', args: ['enabled'], stdout: 'true\n', code: 0, after: true },
      { sub: 'is-enabled', args: ['enabled'], stdout: '', code: 0, after: true },
      { sub: 'set', args: ['enabled', 'false'], stdout: '', code: 0, after: false },
      { sub: 'toggle', args: ['enabled'], stdout: 'false\n', code: 0, after: false }
    ];

    CONFIG_CASES.forEach(({ sub, args, stdout, code, after }) => {
      itRoutesWithInvocationLog(sub, path.join(SCRIPTS_DIR, 'config.sh'), {
        command: `monitor-issues-config-${sub}`,
        prepare: async ({ repoPath }) => {
          await mkdir(path.dirname(monitorConfigFile(repoPath)), { recursive: true });
          await writeFile(monitorConfigFile(repoPath), JSON.stringify({ 'monitor-issues': { enabled: true } }));

          return { args: [sub, ...args] };
        },
        check: async (result, { repoPath }) => {
          expect(result).toEqual({ stdout, stderr: '', code });
          expect(JSON.parse(await readFile(monitorConfigFile(repoPath), 'utf8'))['monitor-issues'].enabled).toEqual(after);
        },
        dockerArgs: ({ repoPath }) => [repoPath, ...args]
      });
    });
  });

  describe('rewrite_queue.sh (docker batch 1)', () => {
    const QUEUE_CASES = [
      { sub: 'push', args: ['9'], stdout: 'Pushed: 9\n', ids: ['5', '9'] },
      { sub: 'pop', args: [], stdout: '5\n', ids: [] }
    ];

    QUEUE_CASES.forEach(({ sub, args, stdout, ids }) => {
      itRoutesWithInvocationLog(sub, path.join(SCRIPTS_DIR, 'rewrite_queue.sh'), {
        command: `monitor-issues-rewrite-queue-${sub}`,
        prepare: async ({ repoPath }) => {
          await writeFile(rewriteQueueFile(repoPath), JSON.stringify([{ id: '5' }]));

          return { args: [sub, ...args] };
        },
        check: async (result, { repoPath }) => {
          expect(result).toEqual({ stdout, stderr: '', code: 0 });
          expect(JSON.parse(await readFile(rewriteQueueFile(repoPath), 'utf8')).map(({ id }) => id)).toEqual(ids);
        },
        dockerArgs: ({ repoPath }) => [repoPath, ...args]
      });
    });
  });
});
