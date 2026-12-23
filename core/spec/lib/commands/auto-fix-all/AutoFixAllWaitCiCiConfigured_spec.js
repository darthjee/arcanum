import { fakeFetch, newWaitCi, stubRepoConfig } from '../../../support/factories/autoFixAllWaitCi.js';

describe('AutoFixAllWaitCi (ci_configured)', () => {
  describe('#run', () => {
    describe('ci_configured', () => {
      it('reports "passed\\n" immediately when ci_configured is false and there are no check-runs', async () => {
        const sleepFn = jasmine.createSpy('sleep').and.resolveTo(undefined);
        const instance = newWaitCi({
          repoConfig: stubRepoConfig({ ciConfigured: false }),
          fetchFn: fakeFetch({ checkRunsSequence: [[]] }),
          sleepFn
        });

        await expectAsync(instance.run()).toBeResolvedTo('passed\n');
        expect(sleepFn).not.toHaveBeenCalled();
      });

      it('still falls through to the cap-based wait when ci_configured is true (the default)', async () => {
        const instance = newWaitCi({
          repoConfig: stubRepoConfig(),
          fetchFn: fakeFetch({ checkRunsSequence: [[]] }),
          deadlineMs: 0
        });

        await expectAsync(instance.run()).toBeResolvedTo('pending\n');
      });

      it('is read only once, not re-read on every poll iteration', async () => {
        const repoConfig = stubRepoConfig({ ciConfigured: false });
        const instance = newWaitCi({
          fetchFn: fakeFetch({
            checkRunsSequence: [
              [{ name: 'build', status: 'in_progress', conclusion: null }],
              []
            ]
          }),
          repoConfig,
          sleepFn: jasmine.createSpy('sleep').and.resolveTo(undefined)
        });

        await expectAsync(instance.run()).toBeResolvedTo('passed\n');
        expect(repoConfig.getCiConfigured).toHaveBeenCalledTimes(1);
      });
    });
  });
});
