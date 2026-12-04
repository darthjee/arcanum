import BlockerReport from '../../../../lib/utils/issue/BlockerReport.js';

const REPO = 'darthjee/arcanum';

/**
 * @param {number} number - the blocker's issue number.
 * @param {string} state - `open` or `closed`.
 * @param {(string|null)} reason - its `state_reason`.
 * @param {string} [fullName] - its repository.
 * @returns {object} a REST blocker.
 */
const api = (number, state, reason, fullName = REPO) => ({
  number, state, state_reason: reason, repository: { full_name: fullName }
});

describe('BlockerReport', () => {
  describe('.fromApi', () => {
    it('is satisfied only for a blocker closed as completed', () => {
      const list = BlockerReport.fromApi([
        api(1, 'closed', 'completed'),
        api(2, 'closed', 'not_planned'),
        api(3, 'closed', 'duplicate'),
        api(4, 'open', 'reopened'),
        api(5, 'open', null)
      ], REPO);

      expect(list.map((entry) => entry.satisfied)).toEqual([true, false, false, false, false]);
    });

    it('reports a same-repo blocker as a bare number and a cross-repo one as owner/repo#n', () => {
      const list = BlockerReport.fromApi([api(7, 'open', null), api(8, 'open', null, 'other/repo')], REPO);

      expect(list.map((entry) => [entry.blocker, entry.crossRepo])).toEqual([['7', false], ['other/repo#8', true]]);
    });

    it('reports a null state_reason as an empty reason', () => {
      expect(BlockerReport.fromApi([api(7, 'open', null)], REPO)[0].reason).toEqual('');
    });

    it('treats a blocker without repository data as same-repo', () => {
      expect(BlockerReport.fromApi([{ number: 7, state: 'open', state_reason: null }], REPO)[0].blocker).toEqual('7');
    });
  });

  describe('.format', () => {
    it('renders one KEY=value line per blocker, in order', () => {
      const lines = BlockerReport.format(BlockerReport.fromApi([
        api(1, 'closed', 'completed'),
        api(2, 'open', null, 'other/repo'),
        api(3, 'closed', 'not_planned')
      ], REPO));

      expect(lines).toEqual([
        'BLOCKER=1 STATE=closed REASON=completed SATISFIED=yes',
        'BLOCKER=other/repo#2 STATE=open REASON= SATISFIED=no',
        'BLOCKER=3 STATE=closed REASON=not_planned SATISFIED=no'
      ]);
    });
  });
});
