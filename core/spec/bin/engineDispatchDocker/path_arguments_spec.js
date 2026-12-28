import { existsSync } from 'node:fs';
import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { CONFIG_GET, splitRunArgv } from '../../support/factories/engineDispatchDockerSetup.js';
import { describeDockerDispatch } from '../../support/factories/engineDispatchDockerWorld.js';

// The `--path-arg` mounts and rewrites.

describeDockerDispatch('path arguments', ({ world, useFakeDocker, onlyRunCall }) => {
  let outside;

  beforeEach(async () => {
    outside = path.join(world.tmpDir, 'scratch');
    await mkdir(outside);
  });

  /**
   * Dispatches with one extra path argument at index 3.
   * @param {string} value - the path argument.
   * @param {string} mode - `ro`, `rw` or `rw-mkdir`.
   * @param {object} [opts] - extra dispatch options (e.g. `cwd`).
   * @returns {Promise<{mounts: string[], after: string[]}>} the run's mounts and native argv.
   */
  async function dispatchPathArg(value, mode, opts = {}) {
    const env = await useFakeDocker();

    await world.dispatch({
      env, flags: [`--path-arg=3:${mode}`], args: [world.repoPath, 'auto_merge', value], ...opts
    });

    return splitRunArgv((await onlyRunCall()).argv);
  }

  const repoMount = () => `${world.repoPath}:${world.repoPath}`;

  it('mounts an existing file outside the repo read-only for ro', async () => {
    const file = path.join(outside, 'body.md');

    await writeFile(file, 'body');
    const run = await dispatchPathArg(file, 'ro');

    expect(run.mounts).toEqual([repoMount(), `${file}:${file}:ro`]);
    expect(run.after).toEqual([CONFIG_GET, world.repoPath, 'auto_merge', file]);
  });

  it('mounts the parent directory read-write for rw, even when the file does not exist yet', async () => {
    const run = await dispatchPathArg(path.join(outside, 'out.json'), 'rw');

    expect(run.mounts).toEqual([repoMount(), `${outside}:${outside}`]);
  });

  it('mounts nothing extra for a path inside the repo', async () => {
    const file = path.join(world.repoPath, 'body.md');

    await writeFile(file, 'body');
    const run = await dispatchPathArg(file, 'ro');

    expect(run.mounts).toEqual([repoMount()]);
  });

  it('rewrites a relative path landing outside the repo to absolute, and mounts it', async () => {
    const file = path.join(outside, 'body.md');

    await writeFile(file, 'body');
    const run = await dispatchPathArg('body.md', 'ro', { cwd: outside });

    expect(run.mounts).toEqual([repoMount(), `${file}:${file}:ro`]);
    expect(run.after).toEqual([CONFIG_GET, world.repoPath, 'auto_merge', file]);
  });

  it('keeps a relative path inside the repo as-is, with no extra mount', async () => {
    await writeFile(path.join(world.repoPath, 'body.md'), 'body');
    const run = await dispatchPathArg('body.md', 'ro');

    expect(run.mounts).toEqual([repoMount()]);
    expect(run.after).toEqual([CONFIG_GET, world.repoPath, 'auto_merge', 'body.md']);
  });

  it('ignores a declared index that is absent on this call', async () => {
    const env = await useFakeDocker();

    await world.dispatch({ env, flags: ['--path-arg=5:ro'] });

    expect(splitRunArgv((await onlyRunCall()).argv).mounts).toEqual([repoMount()]);
  });

  it('ignores an empty-string path argument', async () => {
    const run = await dispatchPathArg('', 'ro');

    expect(run.mounts).toEqual([repoMount()]);
    expect(run.after).toEqual([CONFIG_GET, world.repoPath, 'auto_merge', '']);
  });

  it('does not mount a missing ro file', async () => {
    const run = await dispatchPathArg(path.join(outside, 'missing.md'), 'ro');

    expect(run.mounts).toEqual([repoMount()]);
  });

  it('does not mount a missing rw parent', async () => {
    const run = await dispatchPathArg(path.join(outside, 'no-such-dir', 'out.json'), 'rw');

    expect(run.mounts).toEqual([repoMount()]);
  });

  it('mounts the parent directory read-write for rw-mkdir, like rw', async () => {
    const run = await dispatchPathArg(path.join(outside, 'out.json'), 'rw-mkdir');

    expect(run.mounts).toEqual([repoMount(), `${outside}:${outside}`]);
  });

  it('mounts nothing extra for an rw-mkdir path inside the repo', async () => {
    const run = await dispatchPathArg(path.join(world.repoPath, 'nested', 'out.json'), 'rw-mkdir');

    expect(run.mounts).toEqual([repoMount()]);
    expect(existsSync(path.join(world.repoPath, 'nested'))).toBeFalse();
  });

  it('creates a missing rw-mkdir parent on the host, then mounts it read-write', async () => {
    const parent = path.join(outside, 'no-such-dir', 'deeper');
    const run = await dispatchPathArg(path.join(parent, 'out.json'), 'rw-mkdir');

    expect(existsSync(parent)).toBeTrue();
    expect(run.mounts).toEqual([repoMount(), `${parent}:${parent}`]);
  });

  it('rewrites a relative rw-mkdir path landing outside the repo to absolute', async () => {
    const parent = path.join(outside, 'new-dir');
    const run = await dispatchPathArg('new-dir/out.json', 'rw-mkdir', { cwd: outside });

    expect(existsSync(parent)).toBeTrue();
    expect(run.mounts).toEqual([repoMount(), `${parent}:${parent}`]);
    expect(run.after).toEqual([CONFIG_GET, world.repoPath, 'auto_merge', path.join(parent, 'out.json')]);
  });

  it('collapses an ro file nested under an rw-mkdir parent into one read-write mount', async () => {
    const file = path.join(outside, 'body.md');

    await writeFile(file, 'body');
    const env = await useFakeDocker();

    await world.dispatch({
      env,
      flags: ['--path-arg=3:rw-mkdir', '--path-arg=4:ro'],
      args: [world.repoPath, 'auto_merge', path.join(outside, 'out.json'), file]
    });

    expect(splitRunArgv((await onlyRunCall()).argv).mounts).toEqual([repoMount(), `${outside}:${outside}`]);
  });

  it('collapses an ro file nested under an rw parent, and duplicate sources, into one mount', async () => {
    const file = path.join(outside, 'body.md');

    await writeFile(file, 'body');
    const env = await useFakeDocker();

    await world.dispatch({
      env,
      flags: ['--path-arg=3:rw', '--path-arg=4:ro', '--path-arg=5:ro'],
      args: [world.repoPath, 'auto_merge', path.join(outside, 'out.json'), file, file]
    });

    expect(splitRunArgv((await onlyRunCall()).argv).mounts).toEqual([repoMount(), `${outside}:${outside}`]);
  });
});
