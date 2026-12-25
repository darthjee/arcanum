import BlockingQuestions from '../../../../lib/utils/issue/BlockingQuestions.js';

const POINTER = '**Spec hub:** [docs/agents/specs/x.md](docs/agents/specs/x.md)';
const BODY = `${POINTER}\n\n## Context\n\ntext\n`;
const QUESTIONS = [{ stage: 'discuss', question: 'Which one?', pr: 3 }];
const SECTION = [
  '## Blocking questions',
  '',
  'Write each answer after its `Answer:` line, then re-queue the issue.',
  '',
  '### Question 1: discuss',
  '',
  'PR: #3',
  '',
  '> Which one?',
  '',
  'Answer:'
].join('\n');

const answer = (body, text) => body.replace(/^Answer:$/m, `Answer: ${text}`);
const headings = (body) => body.split(/\r?\n/).filter((line) => line === '## Blocking questions').length;

describe('BlockingQuestions', () => {
  describe('.write', () => {
    it('appends the section, keeping the pointer', () => {
      expect(BlockingQuestions.write(BODY, QUESTIONS)).toEqual({ body: `${BODY}\n${SECTION}\n`, count: 1 });
    });

    it('writes into an empty body', () => {
      expect(BlockingQuestions.write('', QUESTIONS).body).toBe(SECTION);
    });

    it('yields a single section when run twice', () => {
      const once = BlockingQuestions.write(BODY, QUESTIONS).body;

      expect(BlockingQuestions.write(once, QUESTIONS).body).toBe(once);
    });

    it('replaces the section in place', () => {
      const body = `${BODY}\n${SECTION}\n\n## After\n\nz\n`;
      const written = BlockingQuestions.write(body, [{ stage: 'ci', question: 'Other?' }]).body;

      expect(written.indexOf('> Other?')).toBeLessThan(written.indexOf('## After'));
      expect(written).not.toContain('Which one?');
      expect(written).not.toContain('PR:');
      expect(written.startsWith(POINTER)).toBeTrue();
    });

    it('retains the answer of an unchanged question', () => {
      const body = answer(`${BODY}\n${SECTION}\n`, 'this one');
      const written = BlockingQuestions.write(body, [{ stage: 'enhance', question: '  Which one?\r\n' }]);

      expect(written.count).toBe(1);
      expect(written.body).toContain('Answer: this one');
    });

    it('keeps an answered entry absent from the new questions, renumbering', () => {
      const body = answer(`${BODY}\n${SECTION}\n`, 'this one');
      const written = BlockingQuestions.write(body, [{ stage: 'ci', question: 'Other?' }]).body;

      expect(BlockingQuestions.list(written).map(({ number, question }) => [number, question]))
        .toEqual([[1, 'Other?'], [2, 'Which one?']]);
    });

    it('merges several sections', () => {
      const body = `${SECTION}\n\n## Mid\n\nm\n\n${answer(SECTION, 'b')}\n`;
      const written = BlockingQuestions.write(body, QUESTIONS).body;

      expect(headings(written)).toBe(1);
      expect(written).toContain('Answer: b');
      expect(written).toContain('## Mid\n\nm');
    });

    it('preserves CRLF', () => {
      const written = BlockingQuestions.write(BODY.replaceAll('\n', '\r\n'), QUESTIONS).body;

      expect(written).toBe(`${BODY}\n${SECTION}\n`.replaceAll('\n', '\r\n'));
    });

    it('quotes question lines so they open nothing', () => {
      const question = `## x\n\`\`\`\nAnswer: no\n${POINTER}`;
      const written = BlockingQuestions.write('', [{ stage: 's', question }]).body;

      expect(BlockingQuestions.list(written)[0]).toEqual(jasmine.objectContaining({ question, answered: false }));
    });

    it('fails on an unclosed fence', () => {
      expect(() => BlockingQuestions.write('```\ncode', QUESTIONS)).toThrowError(/unclosed/);
    });
  });

  describe('.list', () => {
    it('reads a multi-line answer', () => {
      const body = answer(SECTION, 'one\n\n```\n## two\n```\n');

      expect(BlockingQuestions.list(body)).toEqual([{
        number: 1, stage: 'discuss', pr: 3, question: 'Which one?', answer: 'one\n\n```\n## two\n```', answered: true
      }]);
    });
  });

  describe('.resume', () => {
    const written = `${BODY}\n${SECTION}\n`;

    it('is a no-op without a section', () => {
      expect(BlockingQuestions.resume(BODY)).toEqual({ body: BODY, changed: false, entries: [] });
    });

    it('creates the decisions section from the answers', () => {
      const { body, changed } = BlockingQuestions.resume(answer(written, 'this one'));

      expect(changed).toBeTrue();
      expect(body).toBe(`${BODY}\n## Autonomous decisions\n\n### Answered: discuss\n\nPR: #3\n\n> Which one?\n\nthis one\n`);
    });

    it('appends to an existing decisions section', () => {
      const body = `## Autonomous decisions\n\n- a\n\n## End\n\n${answer(SECTION, 'yes')}`;

      expect(BlockingQuestions.resume(body).body).toBe(
        '## Autonomous decisions\n\n- a\n\n### Answered: discuss\n\nPR: #3\n\n> Which one?\n\nyes\n\n## End'
      );
    });

    it('removes the section and reports unanswered questions', () => {
      const { body, entries } = BlockingQuestions.resume(written);

      expect(body).toBe(BODY);
      expect(entries.map(({ answered }) => answered)).toEqual([false]);
    });

    it('fills a blank entry from the given answers', () => {
      const { body } = BlockingQuestions.resume(written, [{ number: 1, answer: 'from\r\ncomment' }]);

      expect(body).toContain('from\ncomment');
    });

    it('lets the section win over a given answer', () => {
      const { body } = BlockingQuestions.resume(answer(written, 'mine'), [{ number: 1, answer: 'theirs' }]);

      expect(body).toContain('mine');
      expect(body).not.toContain('theirs');
    });

    it('fails on an unclosed fence elsewhere in the body', () => {
      expect(() => BlockingQuestions.resume(`${written}\n## Later\n\n\`\`\`\n`)).toThrowError(/unclosed/);
    });

    it('rejects an unknown entry number', () => {
      expect(() => BlockingQuestions.resume(written, [{ number: 2, answer: 'x' }])).toThrowError(/unknown entry/);
    });
  });
});
