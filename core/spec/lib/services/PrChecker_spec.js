import PrChecker from '../../../lib/services/PrChecker.js';
import SafeFetcher from '../../../lib/utils/safe/SafeFetcher.js';

const PR_NUMBER = 7;
const SHA = 'abc123';

describe('PrChecker', () => {
  const NOW = Date.parse('2026-01-01T12:00:00Z');
  const TIMING = { capMs: 3600000, nowFn: () => NOW };
  const OLD = '2026-01-01T10:59:59Z';
  const AT_CAP = '2026-01-01T11:00:00Z';

  function newChecker({ headSha = SHA, checkRuns = [], commitDate = AT_CAP, safeFetcher = new SafeFetcher() } = {}) {
    const prOperations = {
      headSha: jasmine.createSpy().and.callFake(async () => {
        if (headSha instanceof Error) {
          throw headSha;
        }

        return headSha;
      }),
      checkRuns: jasmine.createSpy().and.callFake(async () => {
        if (checkRuns instanceof Error) {
          throw checkRuns;
        }

        return checkRuns;
      }),
      commitDate: jasmine.createSpy().and.callFake(async () => {
        if (commitDate instanceof Error) {
          throw commitDate;
        }

        return commitDate;
      })
    };
    const prChecker = new PrChecker({ prOperations, safeFetcher });

    return { prChecker, prOperations };
  }

  describe('#pollOnce', () => {
    it('returns "passed\\n" when every check-run has completed successfully', async () => {
      const checkRuns = [
        { name: 'build', status: 'completed', conclusion: 'success' },
        { name: 'test', status: 'completed', conclusion: 'success' }
      ];
      const { prChecker } = newChecker({ checkRuns });

      await expectAsync(prChecker.pollOnce(PR_NUMBER, [])).toBeResolvedTo('passed\n');
    });

    it('returns "failed\\n<names>\\n" when some check-runs failed/cancelled/timed out', async () => {
      const checkRuns = [
        { name: 'build', status: 'completed', conclusion: 'failure' },
        { name: 'test', status: 'completed', conclusion: 'success' },
        { name: 'lint', status: 'completed', conclusion: 'cancelled' }
      ];
      const { prChecker } = newChecker({ checkRuns });

      await expectAsync(prChecker.pollOnce(PR_NUMBER, [])).toBeResolvedTo('failed\nbuild\nlint\n');
    });

    it('returns null when some check-runs are still pending', async () => {
      const checkRuns = [
        { name: 'build', status: 'completed', conclusion: 'success' },
        { name: 'test', status: 'in_progress', conclusion: null }
      ];
      const { prChecker } = newChecker({ checkRuns });

      await expectAsync(prChecker.pollOnce(PR_NUMBER, [])).toBeResolvedTo(null);
    });

    it('returns null when the check-runs array is empty', async () => {
      const { prChecker } = newChecker({ checkRuns: [] });

      await expectAsync(prChecker.pollOnce(PR_NUMBER, [])).toBeResolvedTo(null);
    });

    it('excludes check-runs whose name matches an ignored pattern', async () => {
      const checkRuns = [
        { name: 'flaky-job', status: 'in_progress', conclusion: null },
        { name: 'build', status: 'completed', conclusion: 'success' }
      ];
      const { prChecker } = newChecker({ checkRuns });

      await expectAsync(prChecker.pollOnce(PR_NUMBER, ['^flaky-'])).toBeResolvedTo('passed\n');
    });

    it('returns null when everything is ignored, leaving an empty filtered set', async () => {
      const checkRuns = [{ name: 'flaky-job', status: 'completed', conclusion: 'success' }];
      const { prChecker } = newChecker({ checkRuns });

      await expectAsync(prChecker.pollOnce(PR_NUMBER, ['^flaky-'])).toBeResolvedTo(null);
    });

    it('returns null when prOperations.headSha() throws, via safeFetcher', async () => {
      const { prChecker, prOperations } = newChecker({ headSha: new Error('boom') });

      await expectAsync(prChecker.pollOnce(PR_NUMBER, [])).toBeResolvedTo(null);
      expect(prOperations.checkRuns).not.toHaveBeenCalled();
    });

    it('returns null when prOperations.checkRuns() throws, via safeFetcher', async () => {
      const { prChecker } = newChecker({ checkRuns: new Error('boom') });

      await expectAsync(prChecker.pollOnce(PR_NUMBER, [])).toBeResolvedTo(null);
    });

    it('returns null when an ignored pattern is malformed regex', async () => {
      const checkRuns = [{ name: 'build', status: 'completed', conclusion: 'success' }];
      const { prChecker } = newChecker({ checkRuns });

      await expectAsync(prChecker.pollOnce(PR_NUMBER, ['('])).toBeResolvedTo(null);
    });

    it('treats neutral and skipped conclusions as passing', async () => {
      const checkRuns = [
        { name: 'build', status: 'completed', conclusion: 'neutral' },
        { name: 'test', status: 'completed', conclusion: 'skipped' }
      ];
      const { prChecker } = newChecker({ checkRuns });

      await expectAsync(prChecker.pollOnce(PR_NUMBER, [], TIMING)).toBeResolvedTo('passed\n');
    });

    it('returns "stuck\\n<names>\\n" for action_required/stale runs, even with others still pending', async () => {
      const checkRuns = [
        { name: 'codacy', status: 'completed', conclusion: 'action_required' },
        { name: 'test', status: 'in_progress', conclusion: null },
        { name: 'old', status: 'completed', conclusion: 'stale' }
      ];
      const { prChecker } = newChecker({ checkRuns });

      await expectAsync(prChecker.pollOnce(PR_NUMBER, [], TIMING)).toBeResolvedTo('stuck\ncodacy\nold\n');
    });

    it('does not time out when the wait is exactly the cap', async () => {
      const checkRuns = [{ name: 'test', status: 'in_progress', conclusion: null, started_at: AT_CAP }];
      const { prChecker, prOperations } = newChecker({ checkRuns, commitDate: OLD });

      await expectAsync(prChecker.pollOnce(PR_NUMBER, [], TIMING)).toBeResolvedTo(null);
      expect(prOperations.commitDate).not.toHaveBeenCalled();
    });

    it('returns "timeout\\n<names>\\n" once the earliest start is older than the cap', async () => {
      const checkRuns = [
        { name: 'test', status: 'in_progress', conclusion: null, started_at: AT_CAP },
        { name: 'build', status: 'completed', conclusion: 'success', started_at: OLD }
      ];
      const { prChecker } = newChecker({ checkRuns });

      await expectAsync(prChecker.pollOnce(PR_NUMBER, [], TIMING)).toBeResolvedTo('timeout\ntest\n');
    });

    it('returns a bare "timeout\\n" when no uncompleted run is left to name', async () => {
      const checkRuns = [{ name: 'odd', status: 'completed', conclusion: 'startup_failure', started_at: OLD }];
      const { prChecker } = newChecker({ checkRuns });

      await expectAsync(prChecker.pollOnce(PR_NUMBER, [], TIMING)).toBeResolvedTo('timeout\n');
    });

    it('returns "timeout\\n" for an empty set on a head commit older than the cap', async () => {
      const { prChecker, prOperations } = newChecker({ commitDate: OLD });

      await expectAsync(prChecker.pollOnce(PR_NUMBER, [], TIMING)).toBeResolvedTo('timeout\n');
      expect(prOperations.commitDate).toHaveBeenCalledWith(SHA);
    });

    it('returns null for an empty set when the commit-date lookup throws', async () => {
      const { prChecker } = newChecker({ commitDate: new Error('boom') });

      await expectAsync(prChecker.pollOnce(PR_NUMBER, [], TIMING)).toBeResolvedTo(null);
    });

    it('returns "passed\\n" immediately for an empty set when ciConfigured is false', async () => {
      const { prChecker, prOperations } = newChecker({ checkRuns: [] });

      await expectAsync(
        prChecker.pollOnce(PR_NUMBER, [], { ...TIMING, ciConfigured: false })
      ).toBeResolvedTo('passed\n');
      expect(prOperations.commitDate).not.toHaveBeenCalled();
    });

    it('still falls through to the cap-based wait when ciConfigured is true (the default)', async () => {
      const { prChecker, prOperations } = newChecker({ commitDate: OLD });

      await expectAsync(prChecker.pollOnce(PR_NUMBER, [], TIMING)).toBeResolvedTo('timeout\n');
      expect(prOperations.commitDate).toHaveBeenCalledWith(SHA);
    });
  });
});
