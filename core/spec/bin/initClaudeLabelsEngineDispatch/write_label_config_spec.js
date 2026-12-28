import { mkdir, readFile, realpath, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { itRoutesWithInvocationLog } from '../../support/sharedExamples/invocationLogRouting.js';
import { REPO_ROOT } from '../../support/utils/runCommand.js';
import { createTempDir, removeTempDir } from '../../support/utils/tempDir.js';

// Routing test for the real init-claude write_label_config.sh
// engine_dispatch shim (issue #594): replace/remove/add under
// engine.mode=shell, native and (issue #746, docker batch 2) docker (a
// passthrough fake `docker`). sync_labels.sh is in sync_labels_spec.js.
//
// Both implementations are byte-identical by design, so the routing is
// proven through core/bin/arcanum's invocation log: every case seeds
// `engine.log.location`, which only the native side ever writes to
// (`command <name> invoked at ...`). write_label_config.sh passes its
// <config_path> made absolute against its cwd with
// `--path-arg=1:rw-mkdir` (issue #753): a relative path inside the repo
// needs no mount, an absolute one outside it gets its directory mounted
// read-write — created on the host first when missing, matching the
// shell and native sides' own `mkdir -p`.

const SCRIPTS_DIR = path.join(REPO_ROOT, 'init-claude', 'scripts');
const WRITE_SHIM = path.join(SCRIPTS_DIR, 'write_label_config.sh');

/**
 * Writes the starting `labels.json` (`Old`, `Keep`) under `dir`.
 * @param {string} dir - the directory (created if missing).
 * @returns {Promise<void>} resolves once written.
 */
async function seedLabels(dir) {
  await mkdir(dir, { recursive: true });
  await writeFile(
    path.join(dir, 'labels.json'),
    '{"labels":[{"name":"Old","color":"000000"},{"name":"Keep","color":"333333"}]}'
  );
}

describe('init-claude label commands engine_dispatch routing (via the real shims)', () => {
  const WRITE_CASES = [
    { sub: 'replace', items: ['A:111111', 'B:222222'], expected: ['A:111111', 'B:222222'] },
    { sub: 'remove', items: ['Old'], expected: ['Keep:333333'] },
    { sub: 'add', items: ['New:444444'], expected: ['Old:000000', 'Keep:333333', 'New:444444'] }
  ];

  WRITE_CASES.forEach(({ sub, items, expected }) => {
    const command = `init-claude-write-label-config-${sub}`;

    /**
     * @param {string} file - the label config's path.
     * @returns {(result: object) => Promise<void>} the expectations every mode must meet.
     */
    const expectLabels = (file) => async (result) => {
      expect(result).toEqual({ stdout: '', stderr: '', code: 0 });

      const { labels } = JSON.parse(await readFile(file, 'utf8'));

      expect(labels.map(({ name, color }) => `${name}:${color}`)).toEqual(expected);
    };

    itRoutesWithInvocationLog(`write_label_config.sh ${sub} (relative config inside the repo)`, WRITE_SHIM, {
      command,
      prepare: async ({ repoPath }) => {
        await seedLabels(path.join(repoPath, 'nested'));

        return { args: [sub, 'nested/labels.json', ...items] };
      },
      check: (result, { repoPath }) => expectLabels(path.join(repoPath, 'nested', 'labels.json'))(result),
      dockerArgs: ({ repoPath }) => [repoPath, path.join(repoPath, 'nested', 'labels.json'), ...items]
    });

    let configDir;

    itRoutesWithInvocationLog(`write_label_config.sh ${sub} (absolute config outside the repo)`, WRITE_SHIM, {
      command,
      prepare: async () => {
        configDir = await realpath(await createTempDir('arcanum-core-labels-config-'));
        await seedLabels(configDir);

        return {
          args: [sub, path.join(configDir, 'labels.json'), ...items],
          cleanup: () => removeTempDir(configDir)
        };
      },
      check: (result) => expectLabels(path.join(configDir, 'labels.json'))(result),
      dockerArgs: ({ repoPath }) => [repoPath, path.join(configDir, 'labels.json'), ...items],
      dockerMounts: () => [`${configDir}:${configDir}`]
    });
  });

  [
    { sub: 'replace', items: ['A:111111'], expected: ['A:111111'] },
    { sub: 'add', items: ['New:444444'], expected: ['New:444444'] }
  ].forEach(({ sub, items, expected }) => {
    let configDir;
    let configFile;

    itRoutesWithInvocationLog(`write_label_config.sh ${sub} (config outside the repo, missing parent)`, WRITE_SHIM, {
      command: `init-claude-write-label-config-${sub}`,
      prepare: async () => {
        configDir = await realpath(await createTempDir('arcanum-core-labels-missing-'));
        configFile = path.join(configDir, 'new-dir', 'labels.json');

        return { args: [sub, configFile, ...items], cleanup: () => removeTempDir(configDir) };
      },
      check: async (result) => {
        expect(result).toEqual({ stdout: '', stderr: '', code: 0 });

        const { labels } = JSON.parse(await readFile(configFile, 'utf8'));

        expect(labels.map(({ name, color }) => `${name}:${color}`)).toEqual(expected);
      },
      dockerArgs: ({ repoPath }) => [repoPath, configFile, ...items],
      dockerMounts: () => [`${path.dirname(configFile)}:${path.dirname(configFile)}`]
    });
  });
});
