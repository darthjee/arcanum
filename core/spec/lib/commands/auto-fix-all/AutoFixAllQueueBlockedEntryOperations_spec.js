import path from 'node:path';
import Lock from '../../../../../shared/lib/file/Lock.js';
import BlockerReport from '../../../../lib/utils/issue/BlockerReport.js';
import { captureStdout } from '../../../support/utils/captureStdout.js';
import { createTempDir, removeTempDir } from '../../../support/utils/tempDir.js';
import {
  REPO, createAutoFixAllQueue, readQueueFile, writeQueueFile
} from '../../../support/factories/autoFixAllQueue.js';

const DASH = '—';

/**
 * @param {number} number - the blocker's issue number.
 * @param {string} state - `open` or `closed`.
 * @param {(string|null)} [reason] - its `state_reason`.
 * @param {string} [fullName] - its repository.
 * @returns {object} a REST blocker.
 */
const api = (number, state, reason = null, fullName = REPO) => ({
  number, state, state_reason: reason, repository: { full_name: fullName }
});

/**
 * A `blockerReaderFactory` serving per-id results, `no blockers` otherwise.
 * @param {Record<string, object[]|null>} byId - REST blockers per id; `null` is a failed fetch.
 * @param {string[]} [log] - receives `read:<id>` entries, in call order.
 * @returns {Function} the factory.
 */
function readers(byId, log = []) {
  return () => ({
    read: async (id) => {
      log.push(`read:${id}`);

      return byId[id] === null
        ? { ok: false }
        : { ok: true, blockers: BlockerReport.fromApi(byId[id] ?? [], REPO) };
    }
  });
}

describe('AutoFixAllQueue (blocked-by entry operations)', () => {
  let dir;
  let queueFile;

  beforeEach(async () => {
    dir = await createTempDir();
    queueFile = path.join(dir, '.claude', 'state', 'auto-fix-all-queue.json');
  });

  afterEach(async () => {
    await removeTempDir(dir);
  });

  describe('#push', () => {
    it('accepts a blocker that is already in the queue', async () => {
      await writeQueueFile(queueFile, [{ id: '1' }]);

      const queue = createAutoFixAllQueue(dir, { blockerReaderFactory: readers({ 2: [api(1, 'open')] }) });

      const { stdout } = await captureStdout(() => queue.push('2'));

      expect(stdout.split('\n')[0]).toEqual('Pushed: 2');
      expect(await readQueueFile(queueFile)).toEqual([{ id: '1' }, { id: '2' }]);
    });

    it('fetches the blockers before acquiring the lock, and reads the queue under it', async () => {
      const order = [];
      const lock = new Lock({ sleepMs: 5 });
      const acquire = lock.acquire.bind(lock);

      spyOn(lock, 'acquire').and.callFake(async (file) => {
        order.push('acquire');

        return acquire(file);
      });

      const queue = createAutoFixAllQueue(dir, { lock, blockerReaderFactory: readers({}, order) });

      await captureStdout(() => queue.push('1', '2'));

      expect(order).toEqual(['read:1', 'read:2', 'acquire']);
    });

    it('sees an id queued by an earlier push as ahead', async () => {
      const lock = new Lock({ sleepMs: 5 });
      const first = createAutoFixAllQueue(dir, { lock });
      const second = createAutoFixAllQueue(dir, { lock, blockerReaderFactory: readers({ 2: [api(1, 'open')] }) });

      await captureStdout(async () => {
        await first.push('1');
        await second.push('2');
      });

      expect((await readQueueFile(queueFile)).map((entry) => entry.id)).toEqual(['1', '2']);
    });

    it('releases the lock when nothing is written', async () => {
      const lock = new Lock({ sleepMs: 5 });

      spyOn(lock, 'release').and.callThrough();

      const queue = createAutoFixAllQueue(dir, { lock, blockerReaderFactory: readers({ 2: [api(1, 'open')] }) });

      await captureStdout(() => queue.push('2'));

      expect(lock.release).toHaveBeenCalledTimes(1);
    });
  });

  describe('#save', () => {
    it('does not treat the previous queue as ahead (save overwrites)', async () => {
      await writeQueueFile(queueFile, [{ id: '1' }]);

      const queue = createAutoFixAllQueue(dir, { blockerReaderFactory: readers({ 2: [api(1, 'open')] }) });

      const { stdout } = await captureStdout(() => queue.save('2'));

      expect(stdout).toEqual(`#2 is blocked by #1 ${DASH} queue #1 first\nQueue saved: \n`);
      expect(await readQueueFile(queueFile)).toEqual([{ id: '1' }]);
    });
  });

});
