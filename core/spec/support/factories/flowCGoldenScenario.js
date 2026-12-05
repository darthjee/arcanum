import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import ArcanumSplitIssueCreateSubIssue from '../../../lib/commands/arcanum-split-issue/ArcanumSplitIssueCreateSubIssue.js';
import ArcanumSplitIssuePushSubIssues from '../../../lib/commands/arcanum-split-issue/ArcanumSplitIssuePushSubIssues.js';
import SpawnIssue from '../../../lib/commands/shared/SpawnIssue.js';
import RepoContext from '../../../lib/context/RepoContext.js';
import GithubIssueService from '../../../lib/services/GithubIssueService.js';

export const PARENT_ID = '999';
export const REPO_REF = 'darthjee/arcanum';
const FIRST_NEW_ID = 101;
const ISSUES_DIR = 'docs/agents/issues';
const PARENT_LABELS = 'bug\nReady for Work\n';

export const DRAFTS = [
  { count: '01', slug: 'first_part', title: 'First part', body: 'Do the first thing.\n\n- item one\n- item two\n' },
  { count: '02', slug: 'second_part', title: 'Second part', body: 'Do the second thing.\n' },
  { count: '03', slug: 'third_part', title: 'Third part', body: 'Wrap everything up.\n\nSee the other sub-issues.\n' }
];

/**
 * Writes the sub-issue drafts the way `create_sub_issue_file` writes
 * them: a `# <title>` H1, a blank line, then the body.
 * @param {string} repoPath - the repo's local checkout path.
 * @returns {Promise<void>} resolves once every draft is written.
 */
async function seedDrafts(repoPath) {
  await mkdir(path.join(repoPath, ISSUES_DIR), { recursive: true });

  for (const draft of DRAFTS) {
    await writeFile(
      path.join(repoPath, ISSUES_DIR, `${PARENT_ID}_${draft.count}_${draft.slug}.md`),
      `# ${draft.title}\n\n${draft.body}`
    );
  }
}

/**
 * Builds a recording `fetch` stand-in. Only the method, URL and decoded
 * JSON body are recorded; headers (which carry the token) never are.
 * @param {object[]} calls - the array every call is appended to.
 * @returns {typeof fetch} the fetch stand-in.
 */
function recordingFetch(calls) {
  let nextId = FIRST_NEW_ID;

  return async (url, options = {}) => {
    calls.push({
      kind: 'fetch',
      method: options.method ?? 'GET',
      url,
      body: options.body === undefined ? null : JSON.parse(options.body)
    });

    const number = nextId;

    nextId += 1;

    return {
      ok: true,
      json: async () => ({ number, html_url: `https://github.com/${REPO_REF}/issues/${number}` })
    };
  };
}

/**
 * Builds a recording `execFileAsync` stand-in answering the `gh`
 * lookups `LabelApplicator` and `IssueLinker` make.
 * @param {object[]} calls - the array every call is appended to.
 * @returns {(file: string, args: string[]) => Promise<{stdout: string, stderr: string}>} the stand-in.
 */
function recordingExecFileAsync(calls) {
  return async (file, args) => {
    calls.push({ kind: 'exec', file, args });

    if (args[0] === 'issue' && args[1] === 'view' && args.includes('labels')) {
      return { stdout: PARENT_LABELS, stderr: '' };
    }

    if (args[0] === 'issue' && args[1] === 'view' && args.includes('id')) {
      return { stdout: `NODE_${args[2]}\n`, stderr: '' };
    }

    return { stdout: '', stderr: '' };
  };
}

/**
 * Runs today's (Flow C) split push against recording stand-ins for every
 * GitHub boundary (`fetch` and `gh`), then the per-file recovery path
 * (`create_sub_issue`) for one file, and returns everything that reached
 * GitHub, in order. Nothing here may ever change when the spec-first
 * flows land: a Flow C split must keep sending exactly these calls.
 * @param {string} repoPath - a git repo checkout to seed and run in.
 * @returns {Promise<{push: string, recovery: string, calls: object[]}>}
 *   the push's stdout, the recovery's stdout, and the recorded calls.
 */
export async function recordFlowCSplit(repoPath) {
  const calls = [];
  const execFileAsync = recordingExecFileAsync(calls);
  const origin = {
    resolve: async () => ({ domain: 'github.com', repo: REPO_REF }),
    resolveWithRef: async () => ({ domain: 'github.com', repo: REPO_REF, repoRef: REPO_REF })
  };
  const githubToken = { get: async () => 'fake-token' };
  const context = new RepoContext({
    repoPath,
    origin,
    githubToken,
    configChain: { read: async () => undefined },
    githubIssueService: new GithubIssueService({ origin, githubToken, fetchFn: recordingFetch(calls) })
  });
  const createSubIssue = new ArcanumSplitIssueCreateSubIssue(context, {
    spawnIssue: new SpawnIssue(context, { execFileAsync, sleepFn: async () => {} })
  });
  const pushSubIssues = new ArcanumSplitIssuePushSubIssues(context, { createSubIssue });

  await seedDrafts(repoPath);

  const push = await pushSubIssues.run(PARENT_ID);
  const recovery = await createSubIssue.run(
    PARENT_ID,
    `${ISSUES_DIR}/${PARENT_ID}_02_${DRAFTS[1].slug}.md`
  );

  return { push, recovery, calls };
}
