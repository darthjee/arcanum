import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import {
  CONFIG_GET,
  CRASH,
  IMAGE,
  dockerUnavailableWarning,
  seedEngineConfig,
  splitRunArgv,
  subcommands,
  writeEnvDumpBin
} from '../../support/factories/engineDispatchDockerSetup.js';
import { describeDockerDispatch } from '../../support/factories/engineDispatchDockerWorld.js';
import { DOCKER_PRESETS } from '../../support/utils/fakeDockerBin.js';
import { git, runCommand } from '../../support/utils/runCommand.js';

// Exit codes and streams, image acquisition and the nested guard env.

describeDockerDispatch('exit codes and streams', ({ world, useFakeDocker, onlyRunCall }) => {
  [0, 1, 3, 4, 130].forEach((code) => {
    it(`passes a docker run exit code ${code} through, keeping stdout and stderr separate`, async () => {
      const env = await useFakeDocker({ run: { code, stdout: 'out\n', stderr: 'err\n' } });
      const result = await world.dispatch({ env });

      expect(result).toEqual({ stdout: 'out\n', stderr: 'err\n', code });
      await onlyRunCall();
    });
  });

  [125, 126, 127].forEach((code) => {
    it(`falls back to native once on docker run exit ${code}, Docker's stderr before the warning`, async () => {
      const dockerError = `docker: Error response from daemon: failed with ${code}.\n`;
      const env = await useFakeDocker({ run: { code, stderr: dockerError } });
      const result = await world.dispatch({ env });

      expect(result).toEqual({
        stdout: 'true\n',
        stderr: dockerError + dockerUnavailableWarning(`docker run failed with ${code}`, CONFIG_GET),
        code: 0
      });
      await onlyRunCall();
    });
  });

  describe('passthrough mode (the real core/bin/arcanum with the container argv and env)', () => {
    it('produces the native output and exit code', async () => {
      const env = await useFakeDocker({ mode: 'passthrough' });
      const result = await world.dispatch({ env });

      expect(result).toEqual({ stdout: 'true\n', stderr: '', code: 0 });
      await onlyRunCall();
    });

    it('propagates a native crash with no fallback', async () => {
      const env = await useFakeDocker({ mode: 'passthrough' });
      const result = await world.dispatch({ command: CRASH, env });

      expect(result.code).toEqual(1);
      expect(result.stdout).toEqual('');
      expect(result.stderr).toContain('arcanum: dispatch-fixture: simulated native crash');
      expect(result.stderr).not.toContain('Warning:');
    });
  });
});

describeDockerDispatch('image acquisition', ({ world, useFakeDocker, readCalls, onlyRunCall }) => {
  let install;

  beforeEach(async () => {
    install = path.join(world.tmpDir, 'install');
    await mkdir(install);
  });

  it('pulls a missing image, printing the Info line on stderr only', async () => {
    const env = await useFakeDocker({ inspect: DOCKER_PRESETS.imageMissing, run: { stdout: 'ran\n' } });
    const result = await world.dispatch({ env });
    const calls = await readCalls();

    expect(result).toEqual({
      stdout: 'ran\n', stderr: `Info: pulling ${IMAGE} (first docker call for this version)…\n`, code: 0
    });
    expect(calls.filter(({ argv }) => argv[0] === 'pull').map(({ argv }) => argv)).toEqual([['pull', IMAGE]]);
    expect(subcommands(calls)).not.toContain('build');
    expect(subcommands(calls).at(-1)).toEqual('run');
  }, 20000);

  it('builds the runtime target with the version build arg when the pull fails', async () => {
    await writeFile(path.join(install, 'arcanum.json'), JSON.stringify({ version: '1.2.3' }));
    const ref = 'darthjee/arcanum:1.2.3';
    const env = await useFakeDocker({ inspect: DOCKER_PRESETS.imageMissing, pull: { code: 1 }, run: { stdout: 'ran\n' } });
    const result = await world.dispatch({ env, overrides: { installRoot: install } });
    const calls = await readCalls();

    expect(result).toEqual({
      stdout: 'ran\n',
      stderr: `Info: pulling ${ref} (first docker call for this version)…\nInfo: building ${ref}…\n`,
      code: 0
    });
    expect(calls.filter(({ argv }) => argv[0] === 'build').map(({ argv }) => argv)).toEqual([[
      'build', '-f', path.join(install, 'core', 'Dockerfile'), '--target', 'runtime',
      '--build-arg', 'ARCANUM_VERSION=1.2.3', '-t', ref, install
    ]]);
    expect(splitRunArgv((await onlyRunCall()).argv).image).toEqual(ref);
  }, 20000);

  it('tags a dev install (no exact tag on HEAD) local-<sha> and builds it without pulling', async () => {
    await git(['init', '-q'], install);
    await git(['-c', 'commit.gpgsign=false', 'commit', '-q', '--allow-empty', '-m', 'dev'], install);
    const sha = (await runCommand(['git', '-C', install, 'rev-parse', '--short', 'HEAD'], install)).stdout.trim();
    const ref = `darthjee/arcanum:local-${sha}`;
    const env = await useFakeDocker({ inspect: DOCKER_PRESETS.imageMissing, run: { stdout: 'ran\n' } });
    const result = await world.dispatch({ env, overrides: { installRoot: install } });
    const calls = await readCalls();

    expect(result).toEqual({ stdout: 'ran\n', stderr: `Info: building ${ref}…\n`, code: 0 });
    expect(subcommands(calls)).not.toContain('pull');
    expect(calls.find(({ argv }) => argv[0] === 'build').argv).toContain(`ARCANUM_VERSION=local-${sha}`);
    expect(splitRunArgv((await onlyRunCall()).argv).image).toEqual(ref);
  }, 20000);
});

describeDockerDispatch('nested guard env', ({ world }) => {
  let envDumpBin;

  beforeEach(async () => {
    envDumpBin = await writeEnvDumpBin(world.tmpDir);
  });

  /**
   * @param {object} extraEnv - env on top of the world's.
   * @returns {Promise<object>} the env the native call received.
   */
  async function nativeEnv(extraEnv) {
    const result = await world.dispatch({
      env: { ...world.env, ...extraEnv },
      overrides: { image: IMAGE, nativeBin: envDumpBin }
    });

    expect(result.code).toEqual(0);

    return JSON.parse(result.stdout);
  }

  const infra = {
    ARCANUM_HOST_HOME: '/somewhere/host-home',
    GH_TOKEN: 'nested-token',
    GIT_CONFIG_COUNT: '1',
    GIT_CONFIG_KEY_0: 'safe.directory',
    GIT_CONFIG_VALUE_0: '/somewhere',
    GIT_CONFIG_GLOBAL: '/somewhere/gitconfig',
    UNRELATED: 'nope'
  };

  it('forwards the set container infrastructure env inside the container', async () => {
    const received = await nativeEnv({ ...infra, ARCANUM_IN_DOCKER: '1' });

    expect(received.ARCANUM_IN_DOCKER).toEqual('1');
    expect(received.HOME).toEqual(world.tmpDir);
    expect(received.CLAUDE_CONFIG_DIR).toEqual(world.configDir);
    expect(received.ARCANUM_HOST_HOME).toEqual('/somewhere/host-home');
    expect(received.GH_TOKEN).toEqual('nested-token');
    expect(received.GIT_CONFIG_COUNT).toEqual('1');
    expect(received.GIT_CONFIG_KEY_0).toEqual('safe.directory');
    expect(received.GIT_CONFIG_VALUE_0).toEqual('/somewhere');
    expect(received.GIT_CONFIG_GLOBAL).toEqual('/somewhere/gitconfig');
    expect(received.UNRELATED).toBeUndefined();
    expect(received.GH_HOST).toBeUndefined();
    expect(received.SSH_AUTH_SOCK).toBeUndefined();
  });

  it('forwards only HOME and CLAUDE_CONFIG_DIR on the host', async () => {
    await seedEngineConfig(world.repoPath, {}, 'native');
    const received = await nativeEnv(infra);

    expect(received.ARCANUM_REPO_PATH).toEqual(world.repoPath);
    expect(received.HOME).toEqual(world.tmpDir);
    expect(received.CLAUDE_CONFIG_DIR).toEqual(world.configDir);
    ['ARCANUM_HOST_HOME', 'GH_TOKEN', 'GIT_CONFIG_COUNT', 'GIT_CONFIG_GLOBAL', 'UNRELATED'].forEach((name) => {
      expect(received[name]).withContext(name).toBeUndefined();
    });
  });
});
