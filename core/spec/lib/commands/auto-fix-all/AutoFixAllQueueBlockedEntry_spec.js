import path from 'node:path';
import Lock from '../../../../../shared/lib/file/Lock.js';
import BlockerReport from '../../../../lib/utils/issue/BlockerReport.js';
import { captureStdout } from '../../../support/utils/captureStdout.js';
import { fakeFetch } from '../../../support/utils/fakeFetch.js';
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

/**
 * The ids whose label GET reached the fake fetch (one per tagged id).
 * @param {jasmine.Spy} fetchFn - the fake fetch.
 * @returns {string[]} the distinct tagged ids.
 */
function taggedIds(fetchFn) {
  const ids = fetchFn.calls.allArgs().map(([url]) => url.match(/issues\/(\d+)$/)?.[1]).filter(Boolean);

  return [...new Set(ids)];
}

describe('AutoFixAllQueue (blocked-by entry check)', () => {
  let dir;
  let queueFile;

  beforeEach(async () => {
    dir = await createTempDir();
    queueFile = path.join(dir, '.claude', 'state', 'auto-fix-all-queue.json');
  });

  afterEach(async () => {
    await removeTempDir(dir);
  });

  [
    { op: 'push', label: 'Pushed', existing: [{ id: 'q' }] },
    { op: 'save', label: 'Queue saved', existing: [] }
  ].forEach(({ op, label, existing }) => {
    describe(`#${op} (shared cases)`, () => {
      const fetchFn = () => fakeFetch();

      it('removes Needs Input from written ids only, so a refused id keeps it', async () => {
        const fetch = fakeFetch({ existingLabels: ['Needs Input'] });
        const queue = createAutoFixAllQueue(dir, { fetchFn: fetch, blockerReaderFactory: readers({ 2: [api(9, 'open')] }) });

        await captureStdout(() => queue[op]('1', '2'));

        const removed = fetch.calls.allArgs().filter(([, options]) => options.method === 'DELETE').map(([url]) => url);

        expect(removed).toEqual([`https://api.github.com/repos/${REPO}/issues/1/labels/Needs%20Input`]);
      });

      it('accepts a blocker that is earlier in the same call', async () => {
        const queue = createAutoFixAllQueue(dir, { blockerReaderFactory: readers({ 2: [api(1, 'open')] }) });

        const { stdout } = await captureStdout(() => queue[op]('1', '2'));

        expect(stdout.split('\n')[0]).toEqual(`${label}: 1 2`);
      });

      it('refuses an id whose open blocker is not queued, writing nothing and printing an empty list', async () => {
        await writeQueueFile(queueFile, existing);

        const fetch = fetchFn();
        const queue = createAutoFixAllQueue(dir, { fetchFn: fetch, blockerReaderFactory: readers({ 2: [api(1, 'open')] }) });

        const { stdout } = await captureStdout(() => queue[op]('2'));

        expect(stdout).toEqual(`#2 is blocked by #1 ${DASH} queue #1 first\n${label}: \n`);
        expect(await readQueueFile(queueFile)).toEqual(existing);
        expect(fetch).not.toHaveBeenCalled();
      });

      it('refuses a blocker closed as not planned', async () => {
        const queue = createAutoFixAllQueue(dir, { blockerReaderFactory: readers({ 2: [api(1, 'closed', 'not_planned')] }) });

        const { stdout } = await captureStdout(() => queue[op]('2'));

        expect(stdout).toEqual(`#2 is blocked by #1, closed as not planned\n${label}: \n`);
      });

      it('refuses an open cross-repo blocker', async () => {
        const queue = createAutoFixAllQueue(dir, {
          blockerReaderFactory: readers({ 2: [api(5, 'open', null, 'other/repo')] })
        });

        const { stdout } = await captureStdout(() => queue[op]('2'));

        expect(stdout).toEqual(`#2 is blocked by other/repo#5, which is outside this queue\n${label}: \n`);
      });

      it('refuses both ids of a cycle', async () => {
        const queue = createAutoFixAllQueue(dir, {
          blockerReaderFactory: readers({ 1: [api(2, 'open')], 2: [api(1, 'open')] })
        });

        const { stdout } = await captureStdout(() => queue[op]('1', '2'));

        expect(stdout).toEqual(
          `#1 is blocked by #2 ${DASH} queue #2 first\n#2 is blocked by #1 ${DASH} queue #1 first\n${label}: \n`
        );
      });

      it('writes the blocker and refuses the dependent when the dependent comes first', async () => {
        await writeQueueFile(queueFile, existing);

        const queue = createAutoFixAllQueue(dir, { blockerReaderFactory: readers({ 2: [api(1, 'open')] }) });

        const { stdout } = await captureStdout(() => queue[op]('2', '1'));

        expect(stdout.split('\n').slice(0, 2)).toEqual([`#2 is blocked by #1 ${DASH} queue #1 first`, `${label}: 1`]);
        expect((await readQueueFile(queueFile)).map((entry) => entry.id)).toEqual([...existing.map((e) => e.id), '1']);
      });

      it('stores everything and prints the messages with "warning: " under the warn policy', async () => {
        const queue = createAutoFixAllQueue(dir, {
          policyReader: async () => 'warn',
          blockerReaderFactory: readers({ 2: [api(1, 'open')] })
        });

        const { stdout } = await captureStdout(() => queue[op]('2'));

        expect(stdout.split('\n').slice(0, 2)).toEqual([`warning: #2 is blocked by #1 ${DASH} queue #1 first`, `${label}: 2`]);
        expect((await readQueueFile(queueFile)).map((entry) => entry.id)).toContain('2');
      });

      it('accepts an id whose blockers could not be fetched, saying pop time will check', async () => {
        const queue = createAutoFixAllQueue(dir, { blockerReaderFactory: readers({ 4: null }) });

        const { stdout } = await captureStdout(() => queue[op]('4'));

        expect(stdout.split('\n').slice(0, 2)).toEqual([
          'could not fetch blockers of #4; pop time will check', `${label}: 4`
        ]);
      });

      it('marks as enqueued only the ids actually written', async () => {
        const fetch = fakeFetch();
        const queue = createAutoFixAllQueue(dir, {
          fetchFn: fetch,
          blockerReaderFactory: readers({ 2: [api(1, 'open')] })
        });

        await captureStdout(() => queue[op]('2', '3'));

        expect(taggedIds(fetch)).toEqual(['3']);
      });

      it('fetches every id\'s blockers, in order', async () => {
        const log = [];
        const queue = createAutoFixAllQueue(dir, { blockerReaderFactory: readers({}, log) });

        await captureStdout(() => queue[op]('7', '8', '9'));

        expect(log).toEqual(['read:7', 'read:8', 'read:9']);
      });
    });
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

  describe('default blocker reader and policy', () => {
    beforeEach(() => {
      spyOn(process.stderr, 'write');
    });

    const blockedByFetch = (blockers) => jasmine.createSpy('fetch').and.callFake(async (url) => {
      if (url.includes('/dependencies/blocked_by')) {
        return { ok: true, json: async () => blockers };
      }

      return { ok: true, json: async () => ({ labels: [] }) };
    });

    /**
     * @param {jasmine.Spy} fetch - the fake fetch.
     * @returns {Array} the non-GET calls.
     */
    const writes = (fetch) => fetch.calls.allArgs().filter(([, options]) => options?.method !== undefined);

    it('reads GitHub through the issue client, and never POSTs to the dependencies endpoint', async () => {
      const fetch = blockedByFetch([api(1, 'open')]);
      const queue = createAutoFixAllQueue(dir, { fetchFn: fetch, blockerReaderFactory: undefined });

      const { stdout } = await captureStdout(() => queue.push('2'));

      expect(stdout).toEqual(`#2 is blocked by #1 ${DASH} queue #1 first\nPushed: \n`);
      expect(fetch.calls.allArgs().map(([url]) => url)).toContain(
        `https://api.github.com/repos/${REPO}/issues/2/dependencies/blocked_by?per_page=100`
      );
      expect(writes(fetch).filter(([url]) => url.includes('dependencies'))).toEqual([]);
    });

    it('treats a failed read as a fetch failure', async () => {
      const queue = createAutoFixAllQueue(dir, {
        fetchFn: jasmine.createSpy('fetch').and.resolveTo({ ok: false }),
        blockerReaderFactory: undefined
      });

      const { stdout } = await captureStdout(() => queue.push('2'));

      expect(stdout.split('\n')[0]).toEqual('could not fetch blockers of #2; pop time will check');
    });

    it('reads auto-fix-all.queue.blocked_policy from the config chain: warn', async () => {
      const configChain = { read: jasmine.createSpy('read').and.resolveTo('warn') };
      const queue = createAutoFixAllQueue(dir, {
        configChain, fetchFn: blockedByFetch([api(1, 'open')]), blockerReaderFactory: undefined
      });

      const { stdout } = await captureStdout(() => queue.push('2'));

      expect(configChain.read).toHaveBeenCalledWith(dir, 'auto-fix-all', 'queue.blocked_policy');
      expect(stdout.split('\n')[0]).toEqual(`warning: #2 is blocked by #1 ${DASH} queue #1 first`);
    });

    [undefined, 'refuse', 'bogus'].forEach((value) => {
      it(`falls back to refuse when the key is ${String(value)}`, async () => {
        const configChain = { read: async () => value };
        const queue = createAutoFixAllQueue(dir, {
          configChain, fetchFn: blockedByFetch([api(1, 'open')]), blockerReaderFactory: undefined
        });

        const { stdout } = await captureStdout(() => queue.push('2'));

        expect(stdout).toEqual(`#2 is blocked by #1 ${DASH} queue #1 first\nPushed: \n`);
      });
    });
  });
});
