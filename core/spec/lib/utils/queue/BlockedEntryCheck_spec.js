import BlockedEntryCheck from '../../../../lib/utils/queue/BlockedEntryCheck.js';
import BlockerReport from '../../../../lib/utils/issue/BlockerReport.js';

const REPO = 'darthjee/arcanum';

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
 * @param {object[]} blockers - REST blockers.
 * @returns {{ok: boolean, blockers: object[]}} a successful fetch result.
 */
const ok = (blockers) => ({ ok: true, blockers: BlockerReport.fromApi(blockers, REPO) });

describe('BlockedEntryCheck', () => {
  /**
   * @param {object} options - the check's options (`policy`, `queued` default to refuse / empty).
   * @returns {{accepted: string[], messages: string[]}} the outcome.
   */
  const evaluate = ({ ids, fetched, queued = [], policy = 'refuse' }) =>
    BlockedEntryCheck.evaluate({ ids, fetched: new Map(Object.entries(fetched)), queued, policy });

  it('accepts ids without blockers', () => {
    expect(evaluate({ ids: ['1', '2'], fetched: { 1: ok([]), 2: ok([]) } }))
      .toEqual({ accepted: ['1', '2'], messages: [] });
  });

  it('accepts an id whose blockers are all closed as completed', () => {
    expect(evaluate({ ids: ['1'], fetched: { 1: ok([api(9, 'closed', 'completed')]) } }).accepted).toEqual(['1']);
  });

  it('accepts a blocker that is open and already in the queue', () => {
    expect(evaluate({ ids: ['2'], queued: ['1'], fetched: { 2: ok([api(1, 'open')]) } }).accepted).toEqual(['2']);
  });

  it('accepts a blocker that is earlier in the same call', () => {
    const result = evaluate({ ids: ['1', '2'], fetched: { 1: ok([]), 2: ok([api(1, 'open')]) } });

    expect(result).toEqual({ accepted: ['1', '2'], messages: [] });
  });

  it('refuses a blocker that is not queued', () => {
    expect(evaluate({ ids: ['2'], fetched: { 2: ok([api(1, 'open')]) } }))
      .toEqual({ accepted: [], messages: ['#2 is blocked by #1 — queue #1 first'] });
  });

  it('refuses the dependent and accepts the blocker when the dependent comes first', () => {
    const result = evaluate({ ids: ['2', '1'], fetched: { 2: ok([api(1, 'open')]), 1: ok([]) } });

    expect(result).toEqual({ accepted: ['1'], messages: ['#2 is blocked by #1 — queue #1 first'] });
  });

  it('refuses both ids of a cycle', () => {
    const result = evaluate({ ids: ['1', '2'], fetched: { 1: ok([api(2, 'open')]), 2: ok([api(1, 'open')]) } });

    expect(result.accepted).toEqual([]);
    expect(result.messages).toEqual([
      '#1 is blocked by #2 — queue #2 first',
      '#2 is blocked by #1 — queue #1 first'
    ]);
  });

  it('refuses the dependents of a refused id', () => {
    const result = evaluate({
      ids: ['2', '3'], queued: [], fetched: { 2: ok([api(1, 'open')]), 3: ok([api(2, 'open')]) }
    });

    expect(result.accepted).toEqual([]);
  });

  it('refuses a blocker closed as not planned, naming the reason without underscores', () => {
    expect(evaluate({ ids: ['2'], fetched: { 2: ok([api(1, 'closed', 'not_planned')]) } }))
      .toEqual({ accepted: [], messages: ['#2 is blocked by #1, closed as not planned'] });
  });

  it('refuses a blocker closed as duplicate', () => {
    expect(evaluate({ ids: ['2'], fetched: { 2: ok([api(1, 'closed', 'duplicate')]) } }).messages)
      .toEqual(['#2 is blocked by #1, closed as duplicate']);
  });

  it('refuses an open cross-repo blocker, even when its number is queued', () => {
    expect(evaluate({ ids: ['2'], queued: ['5'], fetched: { 2: ok([api(5, 'open', null, 'other/repo')]) } }))
      .toEqual({ accepted: [], messages: ['#2 is blocked by other/repo#5, which is outside this queue'] });
  });

  it('refuses a reopened blocker that is not queued', () => {
    expect(evaluate({ ids: ['2'], fetched: { 2: ok([api(1, 'open', 'reopened')]) } }).accepted).toEqual([]);
  });

  it('reports every violation of an id, in blocker order', () => {
    const result = evaluate({ ids: ['9'], fetched: { 9: ok([api(1, 'open'), api(2, 'closed', 'not_planned')]) } });

    expect(result.messages).toEqual([
      '#9 is blocked by #1 — queue #1 first',
      '#9 is blocked by #2, closed as not planned'
    ]);
  });

  describe('with the warn policy', () => {
    it('accepts the id and prefixes each message with "warning: "', () => {
      const result = evaluate({ ids: ['2'], policy: 'warn', fetched: { 2: ok([api(1, 'open')]) } });

      expect(result).toEqual({ accepted: ['2'], messages: ['warning: #2 is blocked by #1 — queue #1 first'] });
    });

    it('counts a warned id as ahead for the ids after it', () => {
      const result = evaluate({
        ids: ['2', '3'], policy: 'warn', fetched: { 2: ok([api(1, 'open')]), 3: ok([api(2, 'open')]) }
      });

      expect(result.messages).toEqual(['warning: #2 is blocked by #1 — queue #1 first']);
    });
  });

  it('accepts an id whose fetch failed, saying pop time will check', () => {
    expect(evaluate({ ids: ['4'], fetched: { 4: { ok: false } } }))
      .toEqual({ accepted: ['4'], messages: ['could not fetch blockers of #4; pop time will check'] });
  });

  it('does not duplicate the fetch-failure message under warn', () => {
    expect(evaluate({ ids: ['4'], policy: 'warn', fetched: { 4: { ok: false } } }).messages)
      .toEqual(['could not fetch blockers of #4; pop time will check']);
  });
});
