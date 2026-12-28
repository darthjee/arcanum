import { writeFile } from 'node:fs/promises';
import path from 'node:path';
import {
  autoPlanIssueAutoNextWorld, BRANCH, ID
} from '../../support/factories/autoPlanIssueAutoNextWorld.js';

// "auto-plan-issue-auto-next" parity — see the contract in
// `support/factories/autoPlanIssueAutoNextWorld.js`.

describe('auto-plan-issue-auto-next parity (shell vs. native) when the auto key is not enabled', () => {
  const worlds = autoPlanIssueAutoNextWorld();

  let planShas;

  beforeEach(async () => {
    planShas = await worlds.inBoth((world) => world.preparePlanCommit());
  });

  const CONFIG_OFF = 'CHAIN=no\nREASON=config\nREADY=false\nRELEASED=true\n';

  it('pushes, marks ready, releases and answers REASON=config when the key is absent', async () => {
    const { shell } = await worlds.runBoth((world) => [world.repo, ID], { sameStderr: false });

    expect(shell.code).toBe(0);
    expect(shell.stdout).toBe(CONFIG_OFF);
    expect(await worlds.shell.remoteSha()).toEqual(planShas[0]);
    expect(await worlds.native.remoteSha()).toEqual(planShas[1]);
  });

  it('also pushes and releases when the key is false, ending off issue-<id>', async () => {
    await worlds.inBoth((world) => world.writeAutoKey(false));

    const { shell, native } = await worlds.runBoth((world) => [world.repo, ID], { sameStderr: false });

    expect(shell.stdout).toBe(CONFIG_OFF);
    expect(await worlds.shell.remoteSha()).toEqual(planShas[0]);
    expect(await worlds.native.remoteSha()).toEqual(planShas[1]);
    expect(shell.stderr).toContain('BRANCH=');
    expect(native.stderr).toContain('BRANCH=');

    const shellHead = await worlds.shell.git(['rev-parse', '--abbrev-ref', 'HEAD']);

    expect(shellHead).not.toBe(BRANCH);
    expect(await worlds.native.git(['rev-parse', '--abbrev-ref', 'HEAD'])).toBe(shellHead);
  });

  it('answers RELEASED=false and stays on issue-<id> when the tree is dirty', async () => {
    await worlds.inBoth((world) => writeFile(path.join(world.repo, 'docs', 'plan.md'), '# changed\n'));

    const { shell } = await worlds.runBoth((world) => [world.repo, ID], { sameStderr: false });

    expect(shell.stdout).toBe('CHAIN=no\nREASON=config\nREADY=false\nRELEASED=false\n');
    expect(await worlds.shell.git(['rev-parse', '--abbrev-ref', 'HEAD'])).toBe(BRANCH);
    expect(await worlds.native.git(['rev-parse', '--abbrev-ref', 'HEAD'])).toBe(BRANCH);
  });
});
