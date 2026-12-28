import { writeFile } from 'node:fs/promises';
import path from 'node:path';
import {
  autoPlanIssueAutoNextWorld, ID, normalizeUsage
} from '../../support/factories/autoPlanIssueAutoNextWorld.js';

// "auto-plan-issue-auto-next" parity — see the contract in
// `support/factories/autoPlanIssueAutoNextWorld.js`.

describe('auto-plan-issue-auto-next parity (shell vs. native) usage errors', () => {
  const worlds = autoPlanIssueAutoNextWorld();

  const usageCases = {
    'when <id> is missing': (world) => [world.repo],
    'when no argument is given': () => [],
    'when <repo_path> is empty': () => ['', ID]
  };

  Object.entries(usageCases).forEach(([label, buildArgs]) => {
    it(`exits 1 with empty stdout ${label}`, async () => {
      const { shell } = await worlds.runBoth(buildArgs);

      expect(shell.code).toBe(1);
      expect(shell.stdout).toBe('');
      expect(normalizeUsage(shell.stderr)).toBe('Usage: <script> <repo_path> <id>\n');
    });
  });

  it('exits 1 with empty stdout when <repo_path> is not a directory', async () => {
    const notADir = path.join(worlds.shell.configDir, 'a-file');

    await writeFile(notADir, 'not a directory\n');

    const { shell } = await worlds.runBoth(() => [notADir, ID]);

    expect(shell.code).toBe(1);
    expect(shell.stdout).toBe('');
    expect(shell.stderr).toBe(`Error: repo path '${notADir}' is not a directory\n`);
  });
});

describe('auto-plan-issue-auto-next parity (shell vs. native) when HEAD is not issue-<id>', () => {
  const worlds = autoPlanIssueAutoNextWorld();

  beforeEach(async () => {
    await worlds.inBoth((world) => world.writeAutoKey(true));
  });

  it('answers CHAIN=no / REASON=branch without reading config', async () => {
    const { shell } = await worlds.runBoth((world) => [world.repo, ID]);

    expect(shell).toEqual({ stdout: 'CHAIN=no\nREASON=branch\n', stderr: '', code: 0 });
  });

  it('answers CHAIN=no / REASON=branch on another issue branch', async () => {
    await worlds.inBoth((world) => world.git(['checkout', '--quiet', '-b', 'issue-7150']));

    const { shell } = await worlds.runBoth((world) => [world.repo, ID]);

    expect(shell).toEqual({ stdout: 'CHAIN=no\nREASON=branch\n', stderr: '', code: 0 });
  });

  it('answers CHAIN=no / REASON=branch on a directory that is not a git repo', async () => {
    const { shell } = await worlds.runBoth((world) => [world.configDir, ID]);

    expect(shell).toEqual({ stdout: 'CHAIN=no\nREASON=branch\n', stderr: '', code: 0 });
  });
});
