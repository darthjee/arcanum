import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { splitRunArgv } from '../../support/factories/engineDispatchDockerSetup.js';
import { describeDockerDispatch } from '../../support/factories/engineDispatchDockerWorld.js';

// The `--needs=global-config` additions to the `docker run` argv and env:
// each global file mounted read-only, at its host path, only when it
// exists, plus the variables locating the two inside the container.

/**
 * @param {object} world - the dispatch world (its `HOME` is `tmpDir`).
 * @returns {{harness: string, shared: string}} the two global files.
 */
function globalFiles(world) {
  return {
    harness: path.join(world.configDir, 'arcanum-config.json'),
    shared: path.join(world.tmpDir, '.arcanum', 'config.json')
  };
}

/**
 * @param {string} file - the file to create, with its directory.
 * @returns {Promise<void>} resolves once written.
 */
async function seedFile(file) {
  await mkdir(path.dirname(file), { recursive: true });
  await writeFile(file, '{}');
}

describeDockerDispatch('docker run argv --needs=global-config', ({ world, useFakeDocker, onlyRunCall }) => {
  /**
   * @param {function(object): void} [change] - edits the env before dispatching.
   * @returns {Promise<{mounts: string[], envNames: string[], env: object}>}
   *   the run's mounts past the repo's, its `-e` names and env values.
   */
  async function run(change = () => {}) {
    const env = await useFakeDocker();

    change(env);
    await world.dispatch({ env, flags: ['--needs=global-config'] });

    const call = await onlyRunCall();
    const { mounts, envNames } = splitRunArgv(call.argv);

    expect(mounts[0]).toEqual(`${world.repoPath}:${world.repoPath}`);

    return { mounts: mounts.slice(1), envNames, env: call.env };
  }

  [[], ['harness'], ['shared'], ['harness', 'shared']].forEach((present) => {
    it(`mounts exactly the existing files read-only (${present.join(' and ') || 'none'})`, async () => {
      const files = globalFiles(world);

      await Promise.all(present.map((name) => seedFile(files[name])));
      const { mounts, envNames, env } = await run();

      expect(mounts).toEqual(present.map((name) => `${files[name]}:${files[name]}:ro`));
      expect(envNames).toContain('CLAUDE_CONFIG_DIR');
      expect(envNames).toContain('ARCANUM_HOST_HOME');
      expect(env.CLAUDE_CONFIG_DIR).toEqual(world.configDir);
      expect(env.ARCANUM_HOST_HOME).toEqual(world.tmpDir);
    });
  });

  it('mounts only the harness file when HOME is unset and CLAUDE_CONFIG_DIR is set', async () => {
    const files = globalFiles(world);

    await seedFile(files.harness);
    await seedFile(files.shared);
    const { mounts, envNames, env } = await run((dispatchEnv) => delete dispatchEnv.HOME);

    expect(mounts).toEqual([`${files.harness}:${files.harness}:ro`]);
    expect(env.CLAUDE_CONFIG_DIR).toEqual(world.configDir);
    expect(envNames).not.toContain('ARCANUM_HOST_HOME');
  });

  it('mounts and passes nothing when HOME and CLAUDE_CONFIG_DIR are both unset', async () => {
    const files = globalFiles(world);

    await seedFile(files.harness);
    await seedFile(files.shared);
    const { mounts, envNames } = await run((dispatchEnv) => {
      delete dispatchEnv.HOME;
      delete dispatchEnv.CLAUDE_CONFIG_DIR;
    });

    expect(mounts).toEqual([]);
    expect(envNames).not.toContain('CLAUDE_CONFIG_DIR');
    expect(envNames).not.toContain('ARCANUM_HOST_HOME');
  });
});
