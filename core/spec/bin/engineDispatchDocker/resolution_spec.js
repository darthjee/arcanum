import {
  CONFIG_GET,
  CRASH,
  IMAGE,
  dockerUnavailableWarning,
  noNativeWarning,
  notDockerReadyWarning,
  pathWithoutDocker,
  runCalls,
  seedEngineConfig,
  subcommands
} from '../../support/factories/engineDispatchDockerSetup.js';
import { describeDockerDispatch } from '../../support/factories/engineDispatchDockerWorld.js';
import { DOCKER_PRESETS } from '../../support/utils/fakeDockerBin.js';

// Resolution table, native-only commands and flag validation.

describeDockerDispatch('resolution table', ({ world, useFakeDocker, readCalls }) => {
  it('row 1: with ARCANUM_IN_DOCKER=1 runs native directly, with no docker call at all', async () => {
    const env = await useFakeDocker();
    const result = await world.dispatch({ env: { ...env, ARCANUM_IN_DOCKER: '1' } });

    expect(result).toEqual({ stdout: 'true\n', stderr: '', code: 0 });
    expect(await readCalls()).toEqual([]);
  });

  it('row 2: runs a host-only command natively on the host, with no warning and no docker call', async () => {
    const env = await useFakeDocker();
    const result = await world.dispatch({ status: 'host-only', env });

    expect(result).toEqual({ stdout: 'true\n', stderr: '', code: 0 });
    expect(await readCalls()).toEqual([]);
  });

  it('row 3: runs a "native" command natively on the host with the not-docker-ready warning', async () => {
    const env = await useFakeDocker();
    const result = await world.dispatch({ status: 'native', env });

    expect(result).toEqual({ stdout: 'true\n', stderr: notDockerReadyWarning(CONFIG_GET), code: 0 });
    expect(await readCalls()).toEqual([]);
  });

  it('row 3b: runs a "shell" command\'s shell script with the no-native warning', async () => {
    const env = await useFakeDocker();
    const result = await world.dispatch({ command: CRASH, status: 'shell', env });

    expect(result).toEqual({ stdout: 'true\n', stderr: noNativeWarning(CRASH), code: 0 });
    expect(await readCalls()).toEqual([]);
  });

  it('row 4: falls back to native when no docker binary is on PATH', async () => {
    const env = { ...world.env, PATH: await pathWithoutDocker(world.tmpDir) };
    const result = await world.dispatch({ env });

    expect(result).toEqual({
      stdout: 'true\n', stderr: dockerUnavailableWarning('docker not found', CONFIG_GET), code: 0
    });
  });

  it('row 4: falls back to native when image inspect reports the daemon unreachable', async () => {
    const env = await useFakeDocker({ inspect: DOCKER_PRESETS.daemonDown });
    const result = await world.dispatch({ env });

    expect(result).toEqual({
      stdout: 'true\n', stderr: dockerUnavailableWarning('daemon not reachable', CONFIG_GET), code: 0
    });
    expect(subcommands(await readCalls())).toEqual(['inspect']);
  });

  it('row 4: falls back to native when the image is missing and pull and build both fail', async () => {
    const env = await useFakeDocker({ inspect: DOCKER_PRESETS.imageMissing, pull: { code: 1 }, build: { code: 1 } });
    const result = await world.dispatch({ env });

    expect(result).toEqual({
      stdout: 'true\n',
      stderr: `Info: pulling ${IMAGE} (first docker call for this version)…\n` +
        `Info: building ${IMAGE}…\n` +
        dockerUnavailableWarning(`image ${IMAGE} unavailable`, CONFIG_GET),
      code: 0
    });
    expect(runCalls(await readCalls())).toEqual([]);
  }, 20000);

  it('row 5: runs a "docker" command through docker run, with no warning', async () => {
    const env = await useFakeDocker({ run: { stdout: 'from-container\n' } });
    const result = await world.dispatch({ env });

    expect(result).toEqual({ stdout: 'from-container\n', stderr: '', code: 0 });
    expect(subcommands(await readCalls())).toEqual(['inspect', 'run']);
    expect((await readCalls())[0].argv).toEqual(['image', 'inspect', '--format', '{{.Id}}', IMAGE]);
  });

  it('row 5: treats a missing status key as "shell" for a dual entrypoint (no container)', async () => {
    const env = await useFakeDocker();
    const result = await world.dispatch({ command: CRASH, status: null, env });

    expect(result).toEqual({ stdout: 'true\n', stderr: noNativeWarning(CRASH), code: 0 });
    expect(await readCalls()).toEqual([]);
  });
});

describeDockerDispatch('native-only commands', ({ world, useFakeDocker, readCalls, onlyRunCall }) => {
  /**
   * @param {string} status - the status to give the command.
   * @param {object} env - the env to dispatch with.
   * @returns {Promise<object>} the result.
   */
  function dispatchNativeOnly(status, env) {
    return world.dispatch({ status, env, shellScript: '', flags: ['--native-only'] });
  }

  it('runs a "docker" native-only command through docker run, with no hard error', async () => {
    const env = await useFakeDocker({ run: { stdout: 'from-container\n' } });
    const result = await dispatchNativeOnly('docker', env);

    expect(result).toEqual({ stdout: 'from-container\n', stderr: '', code: 0 });
    await onlyRunCall();
  });

  ['native', 'shell', null].forEach((status) => {
    it(`runs natively on the host with the not-docker-ready warning for status ${status}`, async () => {
      const env = await useFakeDocker();
      const result = await dispatchNativeOnly(status, env);

      expect(result).toEqual({ stdout: 'true\n', stderr: notDockerReadyWarning(CONFIG_GET), code: 0 });
      expect(await readCalls()).toEqual([]);
    });
  });

  it('runs natively on the host, with no warning, for status "host-only"', async () => {
    const env = await useFakeDocker();
    const result = await dispatchNativeOnly('host-only', env);

    expect(result).toEqual({ stdout: 'true\n', stderr: '', code: 0 });
  });

  it('falls back to native with the Docker-unavailable warning when Docker is unavailable', async () => {
    const env = await useFakeDocker({ inspect: DOCKER_PRESETS.daemonDown });
    const result = await dispatchNativeOnly('docker', env);

    expect(result).toEqual({
      stdout: 'true\n', stderr: dockerUnavailableWarning('daemon not reachable', CONFIG_GET), code: 0
    });
  });
});

describeDockerDispatch('flag validation', ({ world, useFakeDocker }) => {
  [
    ['--needs=bogus', '--needs', 'bogus'],
    ['--needs=gh,', '--needs', 'gh,'],
    ['--path-arg=0:ro', '--path-arg', '0:ro'],
    ['--path-arg=1:rx', '--path-arg', '1:rx'],
    ['--path-arg=1:rw-mkdirs', '--path-arg', '1:rw-mkdirs'],
    ['--path-arg=1:ro-mkdir', '--path-arg', '1:ro-mkdir'],
    ['--path-arg=x', '--path-arg', 'x']
  ].forEach(([flag, name, value]) => {
    it(`rejects ${flag}`, async () => {
      const env = await useFakeDocker();
      const result = await world.dispatch({ flags: [flag], env });

      expect(result).toEqual({ stdout: '', stderr: `Error: engine_dispatch: invalid ${name} '${value}'.\n`, code: 1 });
    });
  });

  it('ignores --needs and --path-arg outside the container path', async () => {
    await seedEngineConfig(world.repoPath, {}, 'native');
    const result = await world.dispatch({ flags: ['--needs=gh,remote', '--path-arg=2:ro'] });

    expect(result).toEqual({ stdout: 'true\n', stderr: '', code: 0 });
  });
});
