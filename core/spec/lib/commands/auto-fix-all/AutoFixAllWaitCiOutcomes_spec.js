import {
  fakeClock, fakeFetch, minutesAgo, newWaitCi, stubRepoConfig
} from '../../../support/factories/autoFixAllWaitCi.js';

describe('AutoFixAllWaitCi (check-run outcomes)', () => {
  describe('#run', () => {
    describe('when zero check-runs are registered yet', () => {
      it('keeps polling until check-runs show up', async () => {
        const sleepFn = jasmine.createSpy('sleep').and.resolveTo(undefined);
        const instance = newWaitCi({
          fetchFn: fakeFetch({
            checkRunsSequence: [
              [],
              [{ name: 'build', status: 'completed', conclusion: 'success' }]
            ]
          }),
          repoConfig: stubRepoConfig(),
          sleepFn
        });

        await expectAsync(instance.run()).toBeResolvedTo('passed\n');
        expect(sleepFn).toHaveBeenCalledTimes(1);
        expect(sleepFn).toHaveBeenCalledWith(5000);
      });
    });

    describe('when every (non-ignored) check-run has completed successfully', () => {
      it('resolves with "passed\\n"', async () => {
        const instance = newWaitCi({
          fetchFn: fakeFetch({
            checkRunsSequence: [[
              { name: 'build', status: 'completed', conclusion: 'success' },
              { name: 'lint', status: 'completed', conclusion: 'success' }
            ]]
          }),
          repoConfig: stubRepoConfig()
        });

        await expectAsync(instance.run()).toBeResolvedTo('passed\n');
      });
    });

    describe('when a check-run has completed with a failure/cancelled/timed_out conclusion', () => {
      it('resolves with "failed\\n" plus each failed check-run\'s name', async () => {
        const instance = newWaitCi({
          fetchFn: fakeFetch({
            checkRunsSequence: [[
              { name: 'build', status: 'completed', conclusion: 'failure' },
              { name: 'lint', status: 'completed', conclusion: 'success' },
              { name: 'e2e', status: 'completed', conclusion: 'cancelled' },
              { name: 'deploy', status: 'completed', conclusion: 'timed_out' }
            ]]
          }),
          repoConfig: stubRepoConfig()
        });

        await expectAsync(instance.run()).toBeResolvedTo('failed\nbuild\ne2e\ndeploy\n');
      });
    });

    describe('when a check-run is still pending', () => {
      it('keeps polling until every check-run has completed', async () => {
        const sleepFn = jasmine.createSpy('sleep').and.resolveTo(undefined);
        const instance = newWaitCi({
          fetchFn: fakeFetch({
            checkRunsSequence: [
              [{ name: 'build', status: 'in_progress', conclusion: null }],
              [{ name: 'build', status: 'completed', conclusion: 'success' }]
            ]
          }),
          repoConfig: stubRepoConfig(),
          sleepFn
        });

        await expectAsync(instance.run()).toBeResolvedTo('passed\n');
        expect(sleepFn).toHaveBeenCalledTimes(1);
      });
    });

    const completed = (name, conclusion) => ({ name, status: 'completed', conclusion });
    const running = (name, startedAt, status = 'in_progress') => ({
      name, status, conclusion: null, started_at: startedAt
    });

    function newTimedWaitCi({ checkRuns = [], commitDate = minutesAgo(1), capMinutes = 60, deadlineMs = 0 } = {}) {
      const clock = fakeClock();
      const fetchFn = fakeFetch({ checkRunsSequence: [checkRuns], commitDate });
      const instance = newWaitCi({ fetchFn, repoConfig: stubRepoConfig({ capMinutes }), deadlineMs, ...clock });

      return { instance, fetchFn, ...clock };
    }

    describe('when every completed check-run concluded success, neutral or skipped', () => {
      it('resolves with "passed\\n"', async () => {
        const { instance } = newTimedWaitCi({
          checkRuns: [completed('build', 'success'), completed('lint', 'neutral'), completed('e2e', 'skipped')]
        });

        await expectAsync(instance.run()).toBeResolvedTo('passed\n');
      });
    });

    describe('when a check-run concluded action_required or stale', () => {
      it('resolves with "stuck\\n" plus those names', async () => {
        const { instance } = newTimedWaitCi({
          checkRuns: [completed('codacy', 'action_required'), completed('build', 'success'), completed('old', 'stale')]
        });

        await expectAsync(instance.run()).toBeResolvedTo('stuck\ncodacy\nold\n');
      });

      it('reports "failed" instead when another run failed', async () => {
        const { instance } = newTimedWaitCi({
          checkRuns: [completed('codacy', 'action_required'), completed('build', 'failure')]
        });

        await expectAsync(instance.run()).toBeResolvedTo('failed\nbuild\n');
      });
    });

    describe('when CI has been pending beyond the cap', () => {
      it('resolves with "timeout\\n" plus the not-completed names, measured from the earliest start', async () => {
        const { instance } = newTimedWaitCi({
          checkRuns: [
            { ...completed('build', 'success'), started_at: minutesAgo(61) },
            running('e2e', minutesAgo(2)),
            running('deploy', null, 'queued')
          ]
        });

        await expectAsync(instance.run()).toBeResolvedTo('timeout\ne2e\ndeploy\n');
      });

      it('honours the configured cap', async () => {
        const { instance } = newTimedWaitCi({ checkRuns: [running('e2e', minutesAgo(11))], capMinutes: 10 });

        await expectAsync(instance.run()).toBeResolvedTo('timeout\ne2e\n');
      });

      it('falls back to the commit date when no run has a started_at', async () => {
        const { instance } = newTimedWaitCi({
          checkRuns: [running('e2e', null, 'queued')], commitDate: minutesAgo(61)
        });

        await expectAsync(instance.run()).toBeResolvedTo('timeout\ne2e\n');
      });

      it('resolves with a bare "timeout\\n" with no check-runs and an old commit', async () => {
        const { instance } = newTimedWaitCi({ commitDate: minutesAgo(61) });

        await expectAsync(instance.run()).toBeResolvedTo('timeout\n');
      });
    });

    describe('when the per-call deadline elapses undecided', () => {
      it('resolves with "pending\\n" with no check-runs and a recent commit', async () => {
        const { instance, sleepFn } = newTimedWaitCi({ deadlineMs: 15000 });

        await expectAsync(instance.run()).toBeResolvedTo('pending\n');
        expect(sleepFn).toHaveBeenCalledTimes(3);
      });

      it('polls exactly once with a deadline of 0', async () => {
        const { instance, fetchFn, sleepFn } = newTimedWaitCi({ checkRuns: [running('e2e', minutesAgo(1))] });

        await expectAsync(instance.run()).toBeResolvedTo('pending\n');
        expect(sleepFn).not.toHaveBeenCalled();
        expect(fetchFn.calls.allArgs().filter(([url]) => url.includes('/check-runs')).length).toBe(1);
      });
    });

    describe('the default deadline', () => {
      const VARIABLE = 'ARCANUM_WAIT_CI_DEADLINE_SECONDS';
      let previous;

      beforeEach(() => {
        previous = process.env[VARIABLE];
      });

      afterEach(() => {
        if (previous === undefined) {
          delete process.env[VARIABLE];
        } else {
          process.env[VARIABLE] = previous;
        }
      });

      [
        [undefined, 108],
        ['', 108],
        ['soon', 108],
        ['-1', 108],
        ['1.5', 108],
        ['0', 0],
        ['10', 2]
      ].forEach(([value, sleeps]) => {
        it(`sleeps ${sleeps} times when ${VARIABLE} is ${JSON.stringify(value)}`, async () => {
          if (value === undefined) {
            delete process.env[VARIABLE];
          } else {
            process.env[VARIABLE] = value;
          }

          const { nowFn, sleepFn } = fakeClock();
          const fetchFn = fakeFetch({ commitDate: minutesAgo(1) });
          const instance = newWaitCi({ fetchFn, repoConfig: stubRepoConfig(), nowFn, sleepFn });

          await expectAsync(instance.run()).toBeResolvedTo('pending\n');
          expect(sleepFn).toHaveBeenCalledTimes(sleeps);
        });
      });
    });
  });
});
