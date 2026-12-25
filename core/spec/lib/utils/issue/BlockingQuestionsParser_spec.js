import BlockingQuestionsParser from '../../../../lib/utils/issue/BlockingQuestionsParser.js';

const ENTRY = ['### Question 1: discuss', '', 'PR: #7', '', '> a', '>', '> b', '', 'Answer: yes', 'more', ''];

describe('BlockingQuestionsParser', () => {
  describe('.parse', () => {
    const section = (...lines) => ['## Blocking questions', '', ...lines].join('\n');

    it('parses an entry', () => {
      const { entries } = BlockingQuestionsParser.parse(section(BlockingQuestionsParser.INTRO, '', ...ENTRY));

      expect(entries).toEqual([
        { stage: 'discuss', pr: 7, question: 'a\n\nb', inline: ' yes', tail: ['more'] }
      ]);
    });

    it('accepts CRLF', () => {
      const parsed = BlockingQuestionsParser.parse(section(...ENTRY).replaceAll('\n', '\r\n'));

      expect(parsed.eol).toBe('\r\n');
      expect(parsed.entries[0].question).toBe('a\n\nb');
    });

    it('ends the section at the next heading outside a fence', () => {
      const body = section(...ENTRY, '```', '## fenced', '### Question 2: fenced', '```', '# Next', 'text');
      const { entries, ranges } = BlockingQuestionsParser.parse(body);

      expect(entries.length).toBe(1);
      expect(entries[0].tail).toContain('## fenced');
      expect(ranges[0].end).toBe(body.split('\n').indexOf('# Next'));
    });

    it('ignores a fenced section heading', () => {
      expect(BlockingQuestionsParser.parse('```\n## Blocking questions\n```').ranges).toEqual([]);
    });

    [
      ['stray text', section('hello')],
      ['a removed Answer: line', section('### Question 1: x', '', '> q', '')],
      ['a missing question', section('### Question 1: x', '', 'Answer:')],
      ['a malformed entry heading', section(...ENTRY, '### Question two: x')],
      ['a bare entry heading', section('### Question 1: x')],
      ['an unclosed fence in the section', section(...ENTRY, '```')],
      ['a section hidden by an unclosed fence', `\`\`\`\n${section(...ENTRY)}`]
    ].forEach(([name, body]) => {
      it(`fails on ${name}`, () => {
        expect(() => BlockingQuestionsParser.parse(body)).toThrowError(/cannot parse/);
      });
    });

    it('tolerates an unclosed fence unrelated to any section', () => {
      expect(BlockingQuestionsParser.parse('a\n```\nb').unclosedFence).toBeTrue();
    });
  });
});
