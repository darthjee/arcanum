import { chmod, cp, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import LabelApplicator from '../../lib/utils/issue/LabelApplicator.js';
import { seedGithubLikeRepo } from '../support/factories/githubParitySetup.js';
import { createFakeGhBin } from '../support/utils/fakeGhBin.js';
import { createGitFixtureRepo } from '../support/utils/gitFixtureRepo.js';
import { REPO_ROOT, runCommand } from '../support/utils/runCommand.js';
import { createTempDir, removeTempDir } from '../support/utils/tempDir.js';

// Bash spawn path strips spec type labels (issue #965). Runs the real
// arcanum/_lib/spawn_issue_shell.sh from a temp copy of arcanum/_lib whose
// `github_issue.sh` is replaced by a stub (the real one needs the GitHub
// REST API), with the fake `gh` first on PATH recording every call in
// FAKE_GH_CALL_LOG. The native LabelApplicator is run on the same parent
// labels and must carry the same labels. No network.

const REPO_REF = 'darthjee/arcanum-github-fixture';
const PARENT_LABELS = ['Spec Split', 'spec fold', 'SPEC GENERATION', 'Planning', 'Feature', 'Bug', 'Spawned'];
const EXPECTED_EDIT = `issue edit 42 -R ${REPO_REF} --add-label Feature --add-label Bug --add-label Spawned`;

describe('spawn-issue spec type label strip', () => {
  let repo;
  let fakeGh;
  let libDir;
  let callLog;

  beforeEach(async () => {
    repo = await createGitFixtureRepo();
    fakeGh = await createFakeGhBin();
    libDir = await createTempDir('arcanum-core-spawn-lib-');
    callLog = path.join(fakeGh.binDir, 'calls.log');
    await seedGithubLikeRepo(repo);
    await cp(path.join(REPO_ROOT, 'arcanum', '_lib'), libDir, { recursive: true });
    await writeFile(
      path.join(libDir, 'github_issue.sh'),
      '#!/usr/bin/env bash\nprintf "ID=42\\nTITLE=t\\nFILE=\\nDOMAIN=github.com\\nREPO=x\\n"\n'
    );
    await chmod(path.join(libDir, 'github_issue.sh'), 0o755);
    await writeFile(path.join(repo.repoPath, 'body.md'), 'body\n');
  });

  afterEach(async () => {
    await Promise.all([repo.cleanup(), fakeGh.cleanup(), removeTempDir(libDir)]);
  });

  /**
   * @returns {Promise<string[]>} the recorded `gh` calls.
   */
  async function ghCalls() {
    return (await readFile(callLog, 'utf8')).split('\n').filter(Boolean);
  }

  it('bash drops type labels and pipeline tags, keeping the rest plus Spawned', async () => {
    const env = {
      ...process.env,
      PATH: `${fakeGh.binDir}:${process.env.PATH}`,
      FAKE_GH_CALL_LOG: callLog,
      FAKE_GH_ISSUE_LABELS: PARENT_LABELS.join('\n')
    };
    const result = await runCommand(
      [path.join(libDir, 'spawn_issue_shell.sh'), repo.repoPath, '1', 'Title', path.join(repo.repoPath, 'body.md')],
      repo.repoPath,
      env
    );

    expect(result.code).toEqual(0);
    expect(result.stdout).toContain('STATUS=ok');

    const edits = (await ghCalls()).filter((call) => call.startsWith('issue edit'));

    expect(edits).toEqual([EXPECTED_EDIT]);
  });

  it('native LabelApplicator carries the same labels as bash', async () => {
    const calls = [];
    const execFileAsync = async (command, args) => {
      calls.push(args.join(' '));

      return { stdout: args[1] === 'view' ? `${PARENT_LABELS.join('\n')}\n` : '' };
    };

    await new LabelApplicator({ execFileAsync }).apply('1', '42', REPO_REF);

    expect(calls.filter((call) => call.startsWith('issue edit'))).toEqual([EXPECTED_EDIT]);
  });
});
