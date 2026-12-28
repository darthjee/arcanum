import path from 'node:path';
import AutoFixIssueCommitChange from '../../../lib/commands/auto-fix-issue/AutoFixIssueCommitChange.js';
import AutoNewIssueCommitIssue from '../../../lib/commands/auto-new-issue/AutoNewIssueCommitIssue.js';
import AutoPlanIssueCommitPlan from '../../../lib/commands/auto-plan-issue/AutoPlanIssueCommitPlan.js';
import { removeTempDir } from '../utils/tempDir.js';
import { createCommitCommandRepo } from './commitCommandFixtures.js';

// Per-command description of the three commit commands, used by their
// spec directories and by the commit command shared examples.

/** The issue id every case commits for. */
export const ID = '999';

/** The model coauthor name passed to every command. */
export const MODEL_NAME = 'Node Agent';

/** The model coauthor email passed to every command. */
export const MODEL_EMAIL = 'node@example.com';

/** `AutoPlanIssueCommitPlan`'s description. */
export const COMMIT_PLAN = {
  name: 'AutoPlanIssueCommitPlan',
  CommandClass: AutoPlanIssueCommitPlan,
  fixture: { dirPath: path.join('docs', 'agents', 'plans', '999-some-plan') },
  execFileAsyncOpts: {},
  agent: 'architect',
  subject: 'docs(plan): add implementation plan (issue #999)',
  usage: 'Usage: commit_plan.sh <repo_path> <plan_dir> <id> <model_name> <model_email> [--extra-path <path>]...',
  argNames: ['planDir', 'id', 'modelName', 'modelEmail'],
  args: ({ dirPath }) => [dirPath, ID, MODEL_NAME, MODEL_EMAIL]
};

/** `AutoNewIssueCommitIssue`'s description. */
export const COMMIT_ISSUE = {
  name: 'AutoNewIssueCommitIssue',
  CommandClass: AutoNewIssueCommitIssue,
  fixture: { filePath: path.join('docs', 'agents', 'issues', '999-some-issue.md') },
  execFileAsyncOpts: {},
  agent: 'architect',
  subject: 'docs(issue): add issue file (issue #999)',
  usage: 'Usage: commit_issue.sh <repo_path> <file_path> <id> <model_name> <model_email>',
  argNames: ['filePath', 'id', 'modelName', 'modelEmail'],
  args: ({ filePath }) => [filePath, ID, MODEL_NAME, MODEL_EMAIL]
};

/**
 * `AutoFixIssueCommitChange`'s description. It does not stage, so its
 * fake `git` fails on any `git add` call (`stagesAdd: false`).
 */
export const COMMIT_CHANGE = {
  name: 'AutoFixIssueCommitChange',
  CommandClass: AutoFixIssueCommitChange,
  fixture: {},
  execFileAsyncOpts: { stagesAdd: false },
  agent: 'backend',
  subject: 'fix(core): fix the thing (issue #999)',
  usage: 'Usage: commit_change.sh <repo_path> <type> <scope> <id> <subject> <agent> <model_name> ' +
    '<model_email> [body] [comment_url]',
  argNames: ['type', 'scope', 'id', 'subject', 'agent', 'modelName', 'modelEmail'],
  args: () => ['fix', 'core', ID, 'fix the thing', 'backend', MODEL_NAME, MODEL_EMAIL]
};

/**
 * Registers the `beforeEach`/`afterEach` temp repo lifecycle of one
 * commit command for the enclosing `describe`.
 * @param {{fixture: object}} command - the command's description.
 * @returns {object} a mutable state object — `{ repoPath, filePath,
 *   dirPath }` — populated once `beforeEach` runs.
 */
export function commitCommandRepoFixture({ fixture }) {
  const state = {};

  beforeEach(async () => {
    Object.assign(state, await createCommitCommandRepo(fixture));
  });

  afterEach(async () => {
    await removeTempDir(state.repoPath);
  });

  return state;
}
