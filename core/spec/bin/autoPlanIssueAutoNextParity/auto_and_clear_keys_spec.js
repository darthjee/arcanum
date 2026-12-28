import path from 'node:path';
import {
  autoPlanIssueAutoNextWorld, ID, NOTICE
} from '../../support/factories/autoPlanIssueAutoNextWorld.js';

// "auto-plan-issue-auto-next" parity — see the contract in
// `support/factories/autoPlanIssueAutoNextWorld.js`.

const CLEAR_NOTICE = `auto-continuing: /loop /auto-resolve-issue ${ID} ` +
  '(next_step.auto.auto-plan-issue=true, next_step.clear.auto-plan-issue=true)\n';

describe('auto-plan-issue-auto-next parity (shell vs. native) when the auto key is true', () => {
  const worlds = autoPlanIssueAutoNextWorld();

  let planShas;

  beforeEach(async () => {
    planShas = await worlds.inBoth((world) => world.preparePlanCommit());
    await worlds.inBoth((world) => world.writeAutoKey(true));
  });

  it('pushes the plan commit and answers CHAIN=yes with the notice on stderr', async () => {
    const { shell, native } = await worlds.runBoth((world) => [world.repo, ID], { sameStderr: false });

    expect(shell.code).toBe(0);
    expect(shell.stdout).toBe('CHAIN=yes\nREADY=false\n');
    expect(shell.stderr).toContain(NOTICE);
    expect(native.stderr).toContain(NOTICE);
    expect(await worlds.shell.remoteSha()).toEqual(planShas[0]);
    expect(await worlds.native.remoteSha()).toEqual(planShas[1]);
  });

  it('answers CHAIN=no / REASON=push when the push fails', async () => {
    await worlds.inBoth((world) => world.git(['remote', 'set-url', 'origin', path.join(world.configDir, 'missing.git')]));

    const { shell, native } = await worlds.runBoth((world) => [world.repo, ID], { sameStderr: false });

    expect(shell.code).toBe(0);
    expect(shell.stdout).toBe('CHAIN=no\nREASON=push\n');
    expect(native.stderr.startsWith(NOTICE)).toBeTrue();
    expect(native.stderr.length).toBeGreaterThan(NOTICE.length);
  });
});

describe('auto-plan-issue-auto-next parity (shell vs. native) when the auto and clear keys are true (issue #796)', () => {
  const worlds = autoPlanIssueAutoNextWorld();

  let planShas;

  beforeEach(async () => {
    planShas = await worlds.inBoth((world) => world.preparePlanCommit());
    await worlds.inBoth((world) => world.writeAutoAndClearKeys(true, true));
  });

  it('pushes and answers CHAIN=yes + CLEAR=true with the two-key notice', async () => {
    const { shell, native } = await worlds.runBoth((world) => [world.repo, ID], { sameStderr: false });

    expect(shell.code).toBe(0);
    expect(shell.stdout).toBe('CHAIN=yes\nCLEAR=true\nREADY=false\n');
    expect(shell.stderr).toContain(CLEAR_NOTICE);
    expect(native.stderr).toContain(CLEAR_NOTICE);
    expect(await worlds.shell.remoteSha()).toEqual(planShas[0]);
    expect(await worlds.native.remoteSha()).toEqual(planShas[1]);
  });

  it('answers CHAIN=no / REASON=push without CLEAR when the push fails', async () => {
    await worlds.inBoth((world) => world.git(['remote', 'set-url', 'origin', path.join(world.configDir, 'missing.git')]));

    const { shell, native } = await worlds.runBoth((world) => [world.repo, ID], { sameStderr: false });

    expect(shell.code).toBe(0);
    expect(shell.stdout).toBe('CHAIN=no\nREASON=push\n');
    expect(native.stderr.startsWith(CLEAR_NOTICE)).toBeTrue();
  });

  it('answers CHAIN=no / REASON=branch without CLEAR on another branch', async () => {
    await worlds.inBoth((world) => world.git(['checkout', '--quiet', '-b', 'issue-7150']));

    const { shell } = await worlds.runBoth((world) => [world.repo, ID]);

    expect(shell).toEqual({ stdout: 'CHAIN=no\nREASON=branch\n', stderr: '', code: 0 });
  });
});

describe('auto-plan-issue-auto-next parity (shell vs. native) when the clear key is true but the auto key is not (issue #796)', () => {
  const worlds = autoPlanIssueAutoNextWorld();

  beforeEach(async () => {
    await worlds.inBoth((world) => world.preparePlanCommit());
    await worlds.inBoth((world) => world.writeAutoAndClearKeys(false, true));
  });

  it('answers CHAIN=no / REASON=config without CLEAR', async () => {
    const { shell } = await worlds.runBoth((world) => [world.repo, ID], { sameStderr: false });

    expect(shell.stdout).toBe('CHAIN=no\nREASON=config\nREADY=false\nRELEASED=true\n');
  });
});

describe('auto-plan-issue-auto-next parity (shell vs. native) when the auto key is true and the clear key false (issue #796)', () => {
  const worlds = autoPlanIssueAutoNextWorld();

  beforeEach(async () => {
    await worlds.inBoth((world) => world.preparePlanCommit());
    await worlds.inBoth((world) => world.writeAutoAndClearKeys(true, false));
  });

  it('answers a plain CHAIN=yes with the one-key notice', async () => {
    const { shell, native } = await worlds.runBoth((world) => [world.repo, ID], { sameStderr: false });

    expect(shell.stdout).toBe('CHAIN=yes\nREADY=false\n');
    expect(shell.stderr).toContain(NOTICE);
    expect(native.stderr).toContain(NOTICE);
  });
});
