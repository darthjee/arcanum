import GuardedIssueBodyPush from '../../../lib/services/GuardedIssueBodyPush.js';
import GuardedPushFailure from '../../../lib/utils/errors/GuardedPushFailure.js';
import { captureRejection } from '../../support/utils/captureRejection.js';

const HUB = 'docs/agents/specs/my-topic/specs.md';
const POINTER = `**Spec hub:** [${HUB}](${HUB})`;
const OTHER_HUB = 'docs/agents/specs/other-topic/specs.md';
const OTHER_POINTER = `**Spec hub:** [${OTHER_HUB}](${OTHER_HUB})`;
const REPO = 'darthjee/arcanum';

describe('GuardedIssueBodyPush', () => {
  let currentIssue;
  let getIssue;
  let updateIssue;
  let issueClient;
  let service;

  /**
   * @returns {object} the payload of the last PATCH.
   */
  const pushed = () => updateIssue.calls.mostRecent().args[1];

  beforeEach(() => {
    currentIssue = { body: `# Title\n\n${POINTER}\n\n## Context\n` };
    getIssue = jasmine.createSpy('getIssue').and.callFake(async () => currentIssue);
    updateIssue = jasmine.createSpy('updateIssue').and.resolveTo(undefined);
    issueClient = jasmine.createSpy('issueClient').and.returnValue({ getIssue, updateIssue });
    service = new GuardedIssueBodyPush({
      origin: { resolve: async () => ({ repo: REPO }) },
      githubIssueService: { issueClient }
    });
  });

  describe('#push', () => {
    it('returns the repo, the status and the warnings', async () => {
      const result = await service.push('/repo', '7', '# New\n');

      expect(result.repo).toEqual(REPO);
      expect(result.status).toEqual('reinserted');
      expect(result.warnings.length).toEqual(1);
    });

    it('PATCHes the guarded body and the title', async () => {
      await service.push('/repo', '7', '# New\n', { title: 'New title' });

      expect(updateIssue).toHaveBeenCalledWith('7', {
        title: 'New title',
        body: `# New\n\n${POINTER}\n`
      });
    });

    it('fetches through the client of the given repo path', async () => {
      await service.push('/repo', '7', '# New\n');

      expect(issueClient).toHaveBeenCalledWith('/repo');
      expect(getIssue).toHaveBeenCalledWith('7');
    });

    it('treats a non-string current body as empty', async () => {
      currentIssue = { body: null };

      const result = await service.push('/repo', '7', '# New\n');

      expect(result.status).toEqual('absent');
    });

    it('refuses a changed pointer without allowChange and pushes nothing', async () => {
      const error = await captureRejection(service.push('/repo', '7', `# T\n\n${OTHER_POINTER}\n`));

      expect(error.message).toContain('refusing to push');
      expect(updateIssue).not.toHaveBeenCalled();
    });

    it('lets a changed pointer through with allowChange', async () => {
      const result = await service.push('/repo', '7', `# T\n\n${OTHER_POINTER}\n`, { allowChange: true });

      expect(result.status).toEqual('changed');
      expect(pushed().body).toContain(OTHER_POINTER);
    });

    it('fails closed when the fetch fails', async () => {
      getIssue.and.rejectWith(new Error('boom'));

      const error = await captureRejection(service.push('/repo', '7', '# New\n'));

      expect(error.message).toEqual('boom');
      expect(updateIssue).not.toHaveBeenCalled();
    });

    it('propagates a PATCH failure', async () => {
      updateIssue.and.rejectWith(new Error('patch failed'));

      const error = await captureRejection(service.push('/repo', '7', '# New\n'));

      expect(error.message).toEqual('patch failed');
    });
  });

  describe('#pushPointer', () => {
    it('replaces the existing pointer, with allowChange', async () => {
      const result = await service.pushPointer('/repo', '7', OTHER_HUB, { allowChange: true });

      expect(result.status).toEqual('changed');
      expect(pushed().body).toEqual(`# Title\n\n${OTHER_POINTER}\n\n## Context\n`);
    });

    it('refuses to replace the pointer without allowChange', async () => {
      const error = await captureRejection(service.pushPointer('/repo', '7', OTHER_HUB));

      expect(error.message).toContain('refusing to push');
      expect(updateIssue).not.toHaveBeenCalled();
    });

    it('adds a pointer to a pointer-less body without allowChange', async () => {
      currentIssue = { body: '# Title\n\n## Context\n' };

      const result = await service.pushPointer('/repo', '7', HUB);

      expect(result.status).toEqual('added');
      expect(pushed().body).toEqual(`# Title\n\n${POINTER}\n\n## Context\n`);
    });

    it('rejects an invalid hub path before fetching', async () => {
      const error = await captureRejection(service.pushPointer('/repo', '7', 'docs/other.md'));

      expect(error.message).toContain('Invalid spec hub path');
      expect(getIssue).not.toHaveBeenCalled();
    });

    it('replaces an invalid pointer line', async () => {
      currentIssue = { body: '# Title\n\n**Spec hub:** nothing\n\n## Context\n' };

      await service.pushPointer('/repo', '7', HUB, { allowChange: true });

      expect(pushed().body).toEqual(`# Title\n\n${POINTER}\n\n## Context\n`);
    });
  });

  describe('#pushTransform', () => {
    const append = (body) => ({ body: `${body}more\n`, count: 1 });

    it('transforms the live body, fetched once, and PATCHes it without a title', async () => {
      const result = await service.pushTransform('/repo', '7', append);

      expect(getIssue).toHaveBeenCalledTimes(1);
      expect(pushed()).toEqual({ title: undefined, body: `${currentIssue.body}more\n` });
      expect(result).toEqual({
        pushed: true,
        outcome: { body: `${currentIssue.body}more\n`, count: 1 },
        repo: REPO,
        status: 'unchanged',
        warnings: []
      });
    });

    it('skips the PATCH when the transform reports no change', async () => {
      const result = await service.pushTransform('/repo', '7', (body) => ({ body, changed: false }));

      expect(result.pushed).toBeFalse();
      expect(updateIssue).not.toHaveBeenCalled();
    });

    it('never lets the pointer change, keeping the transform result on the failure', async () => {
      const outcome = { body: `# T\n\n${OTHER_POINTER}\n` };
      const error = await captureRejection(service.pushTransform('/repo', '7', () => outcome));

      expect(error).toBeInstanceOf(GuardedPushFailure);
      expect(error.message).toContain('refusing to push');
      expect(error.outcome).toBe(outcome);
      expect(updateIssue).not.toHaveBeenCalled();
    });

    it('wraps a PATCH failure', async () => {
      updateIssue.and.rejectWith(new Error('patch failed'));

      const error = await captureRejection(service.pushTransform('/repo', '7', append));

      expect(error).toBeInstanceOf(GuardedPushFailure);
      expect(error.message).toEqual('patch failed');
    });

    it('leaves a fetch failure unwrapped, without calling the transform', async () => {
      getIssue.and.rejectWith(new Error('boom'));
      const transform = jasmine.createSpy('transform');

      const error = await captureRejection(service.pushTransform('/repo', '7', transform));

      expect(error).not.toBeInstanceOf(GuardedPushFailure);
      expect(error.message).toEqual('boom');
      expect(transform).not.toHaveBeenCalled();
    });

    it('leaves a transform failure unwrapped and pushes nothing', async () => {
      const failing = () => {
        throw new Error('unreadable');
      };

      const error = await captureRejection(service.pushTransform('/repo', '7', failing));

      expect(error).not.toBeInstanceOf(GuardedPushFailure);
      expect(updateIssue).not.toHaveBeenCalled();
    });
  });

  describe('.withPointer', () => {
    it('replaces a first-line pointer without a leading blank line', () => {
      expect(GuardedIssueBodyPush.withPointer(`${POINTER}\n\n## Context\n`, OTHER_POINTER))
        .toEqual(`${OTHER_POINTER}\n\n## Context\n`);
    });

    it('moves a late pointer to the canonical spot', () => {
      expect(GuardedIssueBodyPush.withPointer(`# T\n\n## Context\n\n${POINTER}\n`, OTHER_POINTER))
        .toEqual(`# T\n\n${OTHER_POINTER}\n\n## Context\n`);
    });

    it('keeps CRLF line endings', () => {
      expect(GuardedIssueBodyPush.withPointer(`# T\r\n\r\n${POINTER}\r\n\r\n## C\r\n`, OTHER_POINTER))
        .toEqual(`# T\r\n\r\n${OTHER_POINTER}\r\n\r\n## C\r\n`);
    });
  });
});
