import FenceScanner from '../../../../lib/utils/issue/FenceScanner.js';

describe('FenceScanner', () => {
  describe('.scan', () => {
    it('marks fenced lines and delimiters as not outside', () => {
      const { outside, openedAt } = FenceScanner.scan(['a', '```js', 'b', '```', 'c']);

      expect(outside).toEqual([true, false, false, false, true]);
      expect(openedAt).toBeNull();
    });

    it('only closes on a long enough run of the same character', () => {
      const { outside } = FenceScanner.scan(['````', '```', '~~~~', '````', 'a']);

      expect(outside).toEqual([false, false, false, false, true]);
    });

    it('does not treat an inline backtick run as a fence', () => {
      expect(FenceScanner.scan(['``` a ` b']).outside).toEqual([true]);
    });

    it('reports the opener of an unclosed fence', () => {
      expect(FenceScanner.scan(['a', '~~~', 'b']).openedAt).toBe(1);
    });
  });
});
