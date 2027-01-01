import path from 'node:path';
import { setupParityTest } from '../../support/factories/githubParitySetup.js';
import {
  readOptional, runNativeMonitor, runShellMonitor, stripTimestamps, writeJson
} from '../../support/factories/monitorIssuesParitySetup.js';
import { seedEngineMode } from '../../support/utils/engineMode.js';
import { git } from '../../support/utils/runCommand.js';

// Parity test for the "monitor-issues-monitor-issues" migrated
// entrypoint (issue #586): runs one poll cycle of
// monitor-issues/scripts/monitor_issues_shell.sh (fake `gh issue list`,
// sub-dispatches forced to `engine.mode=shell`) and of `core/bin/arcanum
// monitor-issues-monitor-issues` (fake `fetch`) against equivalent
// inputs, SIGTERMs both once the cycle's last issue is handled, and
// compares the timestamp-stripped logs plus every file the cycle writes.
const STATE = path.join('.claude', 'state');
const ISSUES = [
  { number: 7, title: 'Seven', updatedAt: '2026-01-02T00:00:00Z', labels: ['Question', 'Created', 'Ready for Work'] },
  { number: 8, title: 'Eight', updatedAt: '2026-01-02T00:00:00Z', labels: ['Bug'] },
  { number: 9, title: 'Nine', updatedAt: '2026-01-02T00:00:00Z', labels: ['Created'] },
  // Epics (issue #692): never dispatched, but their state is recorded.
  { number: 10, title: 'Ten', updatedAt: '2026-01-02T00:00:00Z', labels: ['Ready for Work', 'Epic'] },
  { number: 11, title: 'Eleven', updatedAt: '2026-01-02T00:00:00Z', labels: ['Created', 'Epic'] },
  // Rewrite skip (issue #1030), against 14, which is still pushed. 7 above
  // covers `Question` and 15 below `Ready for Work`.
  { number: 12, title: 'Twelve', updatedAt: '2026-01-02T00:00:00Z', labels: ['Created', 'Ready for Work', 'Enqueued'] },
  { number: 13, title: 'Thirteen', updatedAt: '2026-01-02T00:00:00Z', labels: ['Created', 'Question'] },
  { number: 14, title: 'Fourteen', updatedAt: '2026-01-02T00:00:00Z', labels: ['Created'] },
  { number: 15, title: 'Fifteen', updatedAt: '2026-01-02T00:00:00Z', labels: ['Created', 'Ready for Work'] }
];
const IDS = ISSUES.map(({ number }) => `#${number}`);
const FILES = [
  'issue-7.json',
  'issue-8.json',
  'issue-9.json',
  'issue-10.json',
  'issue-11.json',
  'issue-12.json',
  'issue-13.json',
  'issue-14.json',
  'issue-15.json',
  'auto-fix-all-queue.json',
  'monitor-issues-rewrite-queue.json'
].map((name) => path.join(STATE, name));

/**
 * @param {string} stdout - the captured log so far.
 * @returns {boolean} whether every returned issue has been handled.
 */
function cycleDone(stdout) {
  return IDS.every((id) => new RegExp(`(Processed ${id} |Skipping ${id} |Skipping updated_at write for ${id} )`).test(stdout));
}

/**
 * @param {string|null} content - a state file's content.
 * @returns {string|null} the content with ISO timestamps masked.
 */
function maskTimestamps(content) {
  return content && content.replace(/\d{4}-\d\d-\d\dT\d\d:\d\d:\d\dZ/g, '<ts>');
}

describe('monitor-issues-monitor-issues parity (shell vs. native)', () => {
  it('matches the log and written files for one poll cycle', async () => {
    const ctx = await setupParityTest({
      ghVars: {
        FAKE_GH_ISSUE_LIST_JSON: JSON.stringify(
          ISSUES.map(({ labels, ...rest }) => ({ ...rest, labels: labels.map((name) => ({ name })) }))
        ),
        FAKE_GH_ISSUE_LABELS: 'Created\nReady for Work'
      },
      fetchVars: {
        FAKE_FETCH_SEARCH_ITEMS_JSON: JSON.stringify(ISSUES.map(({ updatedAt, labels, ...rest }) => ({
          ...rest, updated_at: updatedAt, labels: labels.map((name) => ({ name }))
        }))),
        FAKE_FETCH_ISSUE_LABELS: 'Created\nReady for Work'
      }
    });
    const nativeEnv = { ...ctx.nativeEnv, ARCANUM_TEST_FAKE_FETCH: 'monitor-issues' };

    try {
      for (const repo of [ctx.shellRepo, ctx.nativeRepo]) {
        await seedEngineMode(repo, 'shell');
        await git(['config', 'user.ghuser', 'fixture-user'], repo.repoPath);
        await writeJson(repo.repoPath, path.join(STATE, 'issue-9.json'), { updated_at: '2027-01-01T00:00:00Z' });
      }

      const shell = await runShellMonitor(ctx.shellRepo.repoPath, ctx.shellEnv, cycleDone);
      const native = await runNativeMonitor(ctx.nativeRepo.repoPath, nativeEnv, cycleDone);

      expect(shell.timedOut).toBeFalse();
      expect(native.timedOut).toBeFalse();
      expect(stripTimestamps(native.stdout)).toEqual(stripTimestamps(shell.stdout));
      expect(shell.stdout).toContain('Processed #7 — updated_at recorded');

      for (const id of ['10', '11']) {
        expect(shell.stdout).toContain(`Skipping #${id}: Epic`);
        expect(shell.stdout).toContain(`Processed #${id} — updated_at recorded`);
        expect(shell.stdout).not.toContain(`Issue #${id} has actionable tag`);
        expect(await readOptional(ctx.shellRepo.repoPath, path.join(STATE, `issue-${id}.json`))).toContain('updated_at');
      }

      for (const queue of ['auto-fix-all-queue.json', 'monitor-issues-rewrite-queue.json']) {
        const content = await readOptional(ctx.shellRepo.repoPath, path.join(STATE, queue));
        const ids = JSON.parse(content || '[]').map((entry) => String(entry?.id ?? entry));

        expect(ids).withContext(queue).not.toContain('10');
        expect(ids).withContext(queue).not.toContain('11');
      }

      for (const [id, label] of [['7', 'Question'], ['12', 'Enqueued'], ['13', 'Question'], ['15', 'Ready for Work']]) {
        expect(shell.stdout).toContain(`Skipping rewrite of #${id}: ${label}`);
        expect(shell.stdout).toContain(`Processed #${id} — updated_at recorded`);
      }

      const rewriteQueue = await readOptional(ctx.shellRepo.repoPath, path.join(STATE, 'monitor-issues-rewrite-queue.json'));

      expect(JSON.parse(rewriteQueue).map((entry) => String(entry?.id ?? entry))).toEqual(['14']);

      for (const file of FILES) {
        const shellContent = await readOptional(ctx.shellRepo.repoPath, file);
        const nativeContent = await readOptional(ctx.nativeRepo.repoPath, file);

        expect(maskTimestamps(nativeContent)).withContext(file).toEqual(maskTimestamps(shellContent));
      }

      const cursor = path.join(STATE, 'issue-monitor-last-checked.txt');

      expect(await readOptional(ctx.nativeRepo.repoPath, cursor)).toMatch(/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\dZ\n$/);
      expect(await readOptional(ctx.shellRepo.repoPath, cursor)).toMatch(/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\dZ\n$/);
    } finally {
      await ctx.cleanup();
    }
  }, 90000);
});
