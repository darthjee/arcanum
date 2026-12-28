import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { gitConfigPairs, splitRunArgv } from '../../support/factories/engineDispatchDockerSetup.js';
import { describeDockerDispatch } from '../../support/factories/engineDispatchDockerWorld.js';
import { createFakeGhBin } from '../../support/utils/fakeGhBin.js';
import { git } from '../../support/utils/runCommand.js';

// The `--needs=*` additions to the `docker run` argv.

describeDockerDispatch('docker run argv --needs=global-config', ({ world, useFakeDocker, onlyRunCall }) => {
  it('mounts arcanum-config.json read-only and passes CLAUDE_CONFIG_DIR', async () => {
    const file = path.join(world.configDir, 'arcanum-config.json');

    await writeFile(file, '{}');
    const env = await useFakeDocker();

    await world.dispatch({ env, flags: ['--needs=global-config'] });
    const { argv, env: runEnv } = await onlyRunCall();
    const run = splitRunArgv(argv);

    expect(run.mounts).toEqual([`${world.repoPath}:${world.repoPath}`, `${file}:${file}:ro`]);
    expect(run.envNames).toContain('CLAUDE_CONFIG_DIR');
    expect(runEnv.CLAUDE_CONFIG_DIR).toEqual(world.configDir);
  });

  it('mounts nothing when arcanum-config.json does not exist, still passing CLAUDE_CONFIG_DIR', async () => {
    const env = await useFakeDocker();

    await world.dispatch({ env, flags: ['--needs=global-config'] });
    const { argv, env: runEnv } = await onlyRunCall();

    expect(splitRunArgv(argv).mounts).toEqual([`${world.repoPath}:${world.repoPath}`]);
    expect(runEnv.CLAUDE_CONFIG_DIR).toEqual(world.configDir);
  });
});

describeDockerDispatch('docker run argv --needs=gitconfig', ({ world, useFakeDocker, onlyRunCall }) => {
  it('mounts $GIT_CONFIG_GLOBAL read-only and passes it', async () => {
    const file = path.join(world.tmpDir, 'custom-gitconfig');

    await writeFile(file, '[user]\n\tname = T\n');
    const env = await useFakeDocker();

    await world.dispatch({ env: { ...env, GIT_CONFIG_GLOBAL: file }, flags: ['--needs=gitconfig'] });
    const { argv, env: runEnv } = await onlyRunCall();

    expect(splitRunArgv(argv).mounts).toEqual([`${world.repoPath}:${world.repoPath}`, `${file}:${file}:ro`]);
    expect(runEnv.GIT_CONFIG_GLOBAL).toEqual(file);
  });

  it('falls back to ~/.gitconfig', async () => {
    const file = path.join(world.tmpDir, '.gitconfig');

    await writeFile(file, '[user]\n\tname = T\n');
    const env = await useFakeDocker();

    await world.dispatch({ env, flags: ['--needs=gitconfig'] });
    const { argv, env: runEnv } = await onlyRunCall();

    expect(splitRunArgv(argv).mounts).toContain(`${file}:${file}:ro`);
    expect(runEnv.GIT_CONFIG_GLOBAL).toEqual(file);
  });
});

describeDockerDispatch('docker run argv --needs=gh', ({ world, useFakeDocker, onlyRunCall }) => {
  let gh;

  beforeEach(async () => {
    gh = await createFakeGhBin();
  });

  afterEach(async () => {
    await gh.cleanup();
  });

  /**
   * @param {string} origin - the origin URL to set.
   * @returns {Promise<object>} the env, with fake gh and docker on PATH.
   */
  async function ghEnv(origin) {
    await git(['remote', 'add', 'origin', origin], world.repoPath);
    const env = await useFakeDocker();

    return { ...env, PATH: `${gh.binDir}${path.delimiter}${env.PATH}` };
  }

  it('passes an already-set GH_TOKEN by name only', async () => {
    const env = await ghEnv('https://github.com/darthjee/arcanum.git');

    await world.dispatch({ env: { ...env, GH_TOKEN: 'tok-from-env' }, flags: ['--needs=gh'] });
    const { argv, env: runEnv } = await onlyRunCall();

    expect(splitRunArgv(argv).envNames).toContain('GH_TOKEN');
    expect(runEnv.GH_TOKEN).toEqual('tok-from-env');
    expect(argv.join(' ')).not.toContain('tok-from-env');
  });

  it('resolves the token on the host with gh auth token when none is set', async () => {
    const env = await ghEnv('https://github.com/darthjee/arcanum.git');

    await world.dispatch({ env, flags: ['--needs=gh'] });
    const { argv, env: runEnv } = await onlyRunCall();

    expect(runEnv.GH_TOKEN).toEqual('fake-gh-token');
    expect(argv.join(' ')).not.toContain('fake-gh-token');
  });

  it('passes GH_HOST and GH_ENTERPRISE_TOKEN instead of GH_TOKEN on GitHub Enterprise', async () => {
    const env = await ghEnv('https://ghe.example.com/darthjee/arcanum.git');

    await world.dispatch({ env: { ...env, GH_TOKEN: 'ghe-token' }, flags: ['--needs=gh'] });
    const { argv, env: runEnv } = await onlyRunCall();
    const run = splitRunArgv(argv);

    expect(run.envNames).not.toContain('GH_TOKEN');
    expect(runEnv.GH_HOST).toEqual('ghe.example.com');
    expect(runEnv.GH_ENTERPRISE_TOKEN).toEqual('ghe-token');
    expect(argv.join(' ')).not.toContain('ghe-token');
  });
});

describeDockerDispatch('docker run argv --needs=remote', ({ world, useFakeDocker, onlyRunCall }) => {
  const repoGitConfig = () => [['safe.directory', world.repoPath]];

  it('forwards the ssh agent and known_hosts for an ssh remote', async () => {
    const knownHosts = path.join(world.tmpDir, '.ssh', 'known_hosts');
    const sock = path.join(world.tmpDir, 'agent.sock');

    await mkdir(path.dirname(knownHosts));
    await writeFile(knownHosts, '');
    await writeFile(sock, '');
    await git(['remote', 'add', 'origin', 'git@github.com:darthjee/arcanum.git'], world.repoPath);
    const env = await useFakeDocker();

    await world.dispatch({ env: { ...env, SSH_AUTH_SOCK: sock }, flags: ['--needs=remote'] });
    const { argv, env: runEnv } = await onlyRunCall();
    const run = splitRunArgv(argv);
    const containerSock = process.platform === 'darwin'
      ? '/run/host-services/ssh-auth.sock'
      : '/run/arcanum/ssh-agent.sock';
    const hostSock = process.platform === 'darwin' ? containerSock : sock;

    expect(run.mounts).toContain(`${knownHosts}:${knownHosts}:ro`);
    expect(run.mounts).toContain(`${hostSock}:${containerSock}`);
    expect(runEnv.SSH_AUTH_SOCK).toEqual(containerSock);
    expect(runEnv.GIT_SSH_COMMAND)
      .toEqual(`ssh -o UserKnownHostsFile=${knownHosts} -o StrictHostKeyChecking=yes`);
  });

  it('passes GH_TOKEN and the gh credential helper for an https remote', async () => {
    await git(['remote', 'add', 'origin', 'https://github.com/darthjee/arcanum.git'], world.repoPath);
    const env = await useFakeDocker();

    await world.dispatch({ env: { ...env, GH_TOKEN: 'https-token' }, flags: ['--needs=remote'] });
    const { argv, env: runEnv } = await onlyRunCall();

    expect(runEnv.GH_TOKEN).toEqual('https-token');
    expect(gitConfigPairs(runEnv)).toEqual([
      ...repoGitConfig(),
      ['credential.helper', ''],
      ['credential.helper', '!gh auth git-credential']
    ]);
    expect(argv.join(' ')).not.toContain('https-token');
  });
});
