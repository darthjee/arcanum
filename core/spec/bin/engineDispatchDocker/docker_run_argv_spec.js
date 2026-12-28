import { mkdir } from 'node:fs/promises';
import path from 'node:path';
import {
  CONFIG_GET,
  IMAGE,
  fixedRunFlags,
  gitConfigPairs,
  seedEngineConfig,
  seedRepo,
  splitRunArgv
} from '../../support/factories/engineDispatchDockerSetup.js';
import { describeDockerDispatch } from '../../support/factories/engineDispatchDockerWorld.js';
import { git, runCommand } from '../../support/utils/runCommand.js';

// The `docker run` argv built for a "docker" command.

describeDockerDispatch('docker run argv', ({ world, useFakeDocker, onlyRunCall }) => {
  const repoGitConfig = () => [['safe.directory', world.repoPath]];

  it('uses the fixed flags in order, then the image and the native argv', async () => {
    const env = await useFakeDocker();

    await world.dispatch({ env });
    const { argv, env: runEnv } = await onlyRunCall();
    const run = splitRunArgv(argv);

    expect(run.flags.slice(0, fixedRunFlags(world.repoPath).length)).toEqual(fixedRunFlags(world.repoPath));
    expect(run.image).toEqual(IMAGE);
    expect(run.after).toEqual([CONFIG_GET, world.repoPath, 'auto_merge']);
    expect(run.mounts).toEqual([`${world.repoPath}:${world.repoPath}`]);
    expect(run.flags).not.toContain('-t');
    expect(run.flags).not.toContain('--name');
    expect([...run.envNames].sort()).toEqual(
      ['ARCANUM_IN_DOCKER', 'ARCANUM_REPO_PATH', 'GIT_CONFIG_COUNT', 'GIT_CONFIG_KEY_0', 'GIT_CONFIG_VALUE_0']
    );
    expect(runEnv.ARCANUM_IN_DOCKER).toEqual('1');
    expect(runEnv.ARCANUM_REPO_PATH).toEqual(world.repoPath);
    expect(gitConfigPairs(runEnv)).toEqual(repoGitConfig());
  });

  it('prepends the repo path to the native argv with --prepend-repo-path', async () => {
    const env = await useFakeDocker();

    await world.dispatch({ env, flags: ['--prepend-repo-path'], args: ['auto_merge'] });
    const run = splitRunArgv((await onlyRunCall()).argv);

    expect(run.after).toEqual([CONFIG_GET, world.repoPath, 'auto_merge']);
  });

  it('passes every -e as a name only, skips unset names, and never forwards HOME or PATH', async () => {
    const env = await useFakeDocker();

    await world.dispatch({ env: { ...env, FOO: 'foo-value' }, flags: ['HOME', 'PATH', 'FOO', 'UNSET_VAR'] });
    const { argv, env: runEnv } = await onlyRunCall();
    const run = splitRunArgv(argv);

    expect(run.envNames).toContain('FOO');
    expect(run.envNames).not.toContain('HOME');
    expect(run.envNames).not.toContain('PATH');
    expect(run.envNames).not.toContain('UNSET_VAR');
    expect(run.envNames.filter((name) => name.includes('='))).toEqual([]);
    expect(runEnv.FOO).toEqual('foo-value');
    expect(argv.join(' ')).not.toContain('foo-value');
  });

  it('mounts the git common dir and adds its safe.directory for a worktree', async () => {
    const worktree = path.join(world.tmpDir, 'worktree');

    await git(['-c', 'commit.gpgsign=false', 'commit', '-q', '--allow-empty', '-m', 'seed'],
      world.repoPath);
    await git(['worktree', 'add', '-q', '-b', 'wt', worktree], world.repoPath);
    await seedRepo(worktree);
    await seedEngineConfig(worktree);
    const commonDir = (await runCommand(
      ['git', '-C', worktree, 'rev-parse', '--path-format=absolute', '--git-common-dir'], worktree
    )).stdout.trim();
    const env = await useFakeDocker();

    await world.dispatch({ env, repo: worktree, args: [worktree, 'auto_merge'] });
    const { argv, env: runEnv } = await onlyRunCall();

    expect(splitRunArgv(argv).mounts).toEqual([`${worktree}:${worktree}`, `${commonDir}:${commonDir}`]);
    expect(gitConfigPairs(runEnv)).toEqual([['safe.directory', worktree], ['safe.directory', commonDir]]);
  });

  it('mounts the engine.log.location directory when it is set outside the repo', async () => {
    const logDir = path.join(world.tmpDir, 'logs');

    await mkdir(logDir);
    await seedEngineConfig(world.repoPath, { log: { location: logDir } });
    const env = await useFakeDocker();

    await world.dispatch({ env });

    expect(splitRunArgv((await onlyRunCall()).argv).mounts)
      .toEqual([`${world.repoPath}:${world.repoPath}`, `${logDir}:${logDir}`]);
  });

  it('does not mount an engine.log.location inside the repo', async () => {
    await seedEngineConfig(world.repoPath, { log: { location: path.join(world.repoPath, 'logs') } });
    const env = await useFakeDocker();

    await world.dispatch({ env });

    expect(splitRunArgv((await onlyRunCall()).argv).mounts).toEqual([`${world.repoPath}:${world.repoPath}`]);
  });
});
