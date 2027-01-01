import DispatchFailure from '../../../../lib/utils/errors/DispatchFailure.js';
import { createMonitor, logLine } from '../../../support/factories/monitorIssuesMonitorIssues.js';
import { createTempDir, removeTempDir } from '../../../support/utils/tempDir.js';

describe('MonitorIssuesMonitorIssues (dispatch)', () => {
  let dir;

  beforeEach(async () => {
    dir = await createTempDir();
  });

  afterEach(async () => {
    await removeTempDir(dir);
  });

  function issue(number, labels, updatedAt = '2026-01-02T00:00:00Z') {
    return { number, title: `Issue ${number}`, updatedAt, labels: labels.map((name) => ({ name })) };
  }

  it('skips an issue that is not newer than its stored updated_at', async () => {
    const { monitor, stdout, issueStateService, rewriteQueue } = createMonitor(dir, {
      issues: [issue(5, ['Created'], '2026-01-01T00:00:00Z')],
      stored: { 5: '2026-01-01T00:00:00Z' }
    });

    await monitor.run();

    expect(stdout()).toContain(
      logLine('Skipping #5 — not newer (gh=2026-01-01T00:00:00Z stored=2026-01-01T00:00:00Z)')
    );
    expect(rewriteQueue.push).not.toHaveBeenCalled();
    expect(issueStateService.set).not.toHaveBeenCalled();
  });

  it('records updated_at and tags for an issue with no actionable tag', async () => {
    const { monitor, stdout, issueStateService } = createMonitor(dir, { issues: [issue(5, ['Bug'])] });

    await monitor.run();

    expect(stdout()).toContain(logLine('Processing #5 — tags: []'));
    expect(issueStateService.set).toHaveBeenCalledWith('5', 'updated_at', '2026-01-02T03:04:05Z');
    expect(issueStateService.setJson).toHaveBeenCalledWith('5', 'tags', '[]');
    expect(stdout()).toContain(logLine('Processed #5 — updated_at recorded'));
  });

  it('dispatches question (log only) and ready_for_work, skipping the rewrite push of a question issue', async () => {
    const { monitor, stdout, rewriteQueue, autoFixQueue, issueStateService } = createMonitor(dir, {
      issues: [issue(7, ['Ready for Work', 'Created', 'Question'])]
    });

    await monitor.run();

    const output = stdout();

    expect(output).toContain(logLine('Processing #7 — tags: [\n  "ready_for_work",\n  "created",\n  "question"\n]'));
    expect(output).toContain(logLine('Issue #7 has actionable tag \'question\' — blocked on an unanswered question'));
    expect(output).toContain(logLine('Skipping rewrite of #7: Question'));
    expect(output).not.toContain('pushing to rewrite queue');
    expect(output).toContain(logLine('Issue #7 has actionable tag \'ready_for_work\' — pushing to auto-fix-all queue'));
    expect(output.indexOf('\'question\'')).toBeLessThan(output.indexOf('Skipping rewrite'));
    expect(output.indexOf('Skipping rewrite')).toBeLessThan(output.indexOf('\'ready_for_work\''));
    expect(rewriteQueue.push).not.toHaveBeenCalled();
    expect(autoFixQueue.push).toHaveBeenCalledWith('7');
    expect(issueStateService.setJson).toHaveBeenCalledWith(
      '7', 'tags', JSON.stringify(['ready_for_work', 'created', 'question'], null, 2)
    );
  });

  it('pushes a Created issue with no blocking label to the rewrite queue', async () => {
    const { monitor, stdout, rewriteQueue } = createMonitor(dir, { issues: [issue(6, ['Created'])] });

    await monitor.run();

    expect(stdout()).toContain(
      `${logLine('Issue #6 has actionable tag \'created\' — pushing to rewrite queue')}Pushed: 6\n`
    );
    expect(rewriteQueue.push).toHaveBeenCalledWith('6');
  });

  it('reports Ready for Work as the blocker of an issue without Question', async () => {
    const { monitor, stdout, rewriteQueue } = createMonitor(dir, { issues: [issue(7, ['Ready for Work', 'Created'])] });

    await monitor.run();

    expect(stdout()).toContain(logLine('Skipping rewrite of #7: Ready for Work'));
    expect(rewriteQueue.push).not.toHaveBeenCalled();
  });

  [
    { labels: ['Enqueued'], blocker: 'Enqueued' },
    { labels: [], blocker: 'Question' },
    { labels: ['Ready for Work', 'Enqueued'], blocker: 'Enqueued' },
    { labels: ['Ready for Work'], blocker: 'Question' }
  ].forEach(({ labels, blocker }) => {
    it(`skips the rewrite push for ${['Question', ...labels].join(' + ')}, running the other dispatches and recording state`, async () => {
      const { monitor, stdout, rewriteQueue, autoFixQueue, issueStateService } = createMonitor(dir, {
        issues: [issue(12, ['Created', 'Question', ...labels])]
      });

      await monitor.run();

      expect(stdout()).toContain(logLine(`Skipping rewrite of #12: ${blocker}`));
      expect(stdout().split('Skipping rewrite of #12').length).toEqual(2);
      expect(stdout()).not.toContain('pushing to rewrite queue');
      expect(stdout()).toContain(logLine('Issue #12 has actionable tag \'question\' — blocked on an unanswered question'));
      expect(rewriteQueue.push).not.toHaveBeenCalled();
      expect(autoFixQueue.push.calls.count()).toEqual(labels.includes('Ready for Work') ? 1 : 0);
      expect(issueStateService.set).toHaveBeenCalledWith('12', 'updated_at', '2026-01-02T03:04:05Z');
      expect(issueStateService.setJson).toHaveBeenCalledWith('12', 'tags', jasmine.any(String));
    });
  });

  it('does not log a rewrite skip for a blocking label without Created', async () => {
    const { monitor, stdout } = createMonitor(dir, { issues: [issue(13, ['Enqueued', 'Question'])] });

    await monitor.run();

    expect(stdout()).not.toContain('Skipping rewrite');
  });

  it('does not record updated_at when the rewrite-queue push fails', async () => {
    const { monitor, stdout, stderr, rewriteQueue, issueStateService } = createMonitor(dir, {
      issues: [issue(8, ['Created'])]
    });

    rewriteQueue.push.and.rejectWith(new Error('Error: boom'));

    await monitor.run();

    expect(stderr()).toEqual('Error: boom\n');
    expect(stdout()).toContain(logLine('ERROR: failed to push #8 to the rewrite queue'));
    expect(issueStateService.set).not.toHaveBeenCalled();
    expect(stdout()).toContain(
      logLine('Skipping updated_at write for #8 — a dispatched action failed; will retry next poll')
    );
  });

  it('does not record updated_at when the auto-fix-all push fails with a DispatchFailure', async () => {
    const { monitor, stdout, autoFixQueue, issueStateService } = createMonitor(dir, {
      issues: [issue(9, ['Ready for Work'])]
    });

    autoFixQueue.push.and.rejectWith(new DispatchFailure('partial\n', 1));

    await monitor.run();

    expect(stdout()).toContain(`partial\n${logLine('ERROR: failed to push #9 to the queue')}`);
    expect(issueStateService.set).not.toHaveBeenCalled();
    expect(issueStateService.setJson).not.toHaveBeenCalled();
  });

  [
    { label: 'Ready for Work', tag: 'ready_for_work' },
    { label: 'Created', tag: 'created' }
  ].forEach(({ label, tag }) => {
    it(`skips dispatch for an Epic with ${label}, but still records updated_at and tags`, async () => {
      const { monitor, stdout, rewriteQueue, autoFixQueue, issueStateService } = createMonitor(dir, {
        issues: [issue(11, [label, 'Epic'])]
      });

      await monitor.run();

      const tagsJson = JSON.stringify([tag, 'epic'], null, 2);

      expect(stdout()).toContain(logLine('Skipping #11: Epic'));
      expect(stdout()).not.toContain('has actionable tag');
      expect(rewriteQueue.push).not.toHaveBeenCalled();
      expect(autoFixQueue.push).not.toHaveBeenCalled();
      expect(issueStateService.set).toHaveBeenCalledWith('11', 'updated_at', '2026-01-02T03:04:05Z');
      expect(issueStateService.setJson).toHaveBeenCalledWith('11', 'tags', tagsJson);
      expect(stdout()).toContain(logLine('Processed #11 — updated_at recorded'));
    });
  });

  it('processes every returned issue independently', async () => {
    const { monitor, issueStateService } = createMonitor(dir, {
      issues: [issue(1, []), issue(2, ['Created'], '2026-01-01T00:00:00Z'), issue(3, [])],
      stored: { 2: '2026-01-01T00:00:00Z' }
    });

    await monitor.run();

    expect(issueStateService.set.calls.allArgs().map(([id]) => id)).toEqual(['1', '3']);
  });
});
