import DraftTitle from '../../../../lib/utils/issue/DraftTitle.js';

describe('DraftTitle', () => {
  describe('.of', () => {
    it('strips the H1 marker', () => {
      expect(DraftTitle.of('# Shared resolver\n\nBody')).toEqual('Shared resolver');
    });

    it('also strips an Issue: prefix', () => {
      expect(DraftTitle.of('# Issue: Shared resolver\n')).toEqual('Shared resolver');
    });

    it('keeps a first line that is not an H1', () => {
      expect(DraftTitle.of('Plain title\nBody')).toEqual('Plain title');
    });

    it('handles CRLF and empty input', () => {
      expect(DraftTitle.of('# T\r\nBody')).toEqual('T');
      expect(DraftTitle.of('')).toEqual('');
      expect(DraftTitle.of(undefined)).toEqual('');
    });
  });
});
