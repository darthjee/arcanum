import SpecCoverage from '../../../../lib/utils/spec-hub/SpecCoverage.js';

const UNITS = ['`a.md`', '`b.md`'];
const COVERAGE = { '`a.md`': { title: 'Shared a' }, '`b.md`': { waived: 'build history' } };
const TABLE = [
  '## Coverage',
  '| Fold-map row | Covered by |',
  '| --- | --- |',
  '| `a.md` | Shared a |',
  '| `b.md` | waived: build history |'
];

describe('SpecCoverage', () => {
  describe('.gaps', () => {
    it('lists units that are neither covered nor waived, in order', () => {
      expect(SpecCoverage.gaps(['x', 'y', 'z'], { y: { title: 't' }, z: { waived: ' ' }, x: {} })).toEqual(['x', 'z']);
    });

    it('is empty when everything is mapped', () => {
      expect(SpecCoverage.gaps(UNITS, COVERAGE)).toEqual([]);
    });
  });

  describe('.cellProblem', () => {
    it('refuses blank values, pipes and newlines', () => {
      expect(SpecCoverage.cellProblem('the title', ' ')).toContain('must not be blank');
      expect(SpecCoverage.cellProblem('the title', undefined)).toContain('must not be blank');
      expect(SpecCoverage.cellProblem('the title', 'a|b')).toContain('must not contain');
      expect(SpecCoverage.cellProblem('the title', 'a\nb')).toContain('must not contain');
      expect(SpecCoverage.cellProblem('the title', 'fine')).toBeNull();
    });
  });

  describe('.table', () => {
    it('renders reentrancy.md\'s shape in unit order', () => {
      expect(SpecCoverage.table(UNITS, COVERAGE)).toEqual(TABLE);
    });
  });

  describe('.replaceSection', () => {
    it('appends the section to a body without one', () => {
      expect(SpecCoverage.replaceSection('# T\n\nBody\n\n', TABLE)).toEqual(`# T\n\nBody\n\n${TABLE.join('\n')}\n`);
    });

    it('replaces an existing section up to the next heading and is idempotent', () => {
      const body = '# T\n\n## Coverage\n| old |\n\n## After\n\ntext\n';
      const once = SpecCoverage.replaceSection(body, TABLE);

      expect(once).toEqual(`# T\n\n${TABLE.join('\n')}\n\n## After\n\ntext\n`);
      expect(SpecCoverage.replaceSection(once, TABLE)).toEqual(once);
    });

    it('replaces a section that runs to the end of the body without duplicating it', () => {
      const once = SpecCoverage.replaceSection('# T\n\n## Coverage\n| old |\n', TABLE);

      expect(once).toEqual(`# T\n\n${TABLE.join('\n')}\n`);
      expect(SpecCoverage.replaceSection(once, TABLE)).toEqual(once);
    });

    it('ignores a Coverage heading inside a code fence', () => {
      const body = '# T\n\n```\n## Coverage\n```\n';

      expect(SpecCoverage.replaceSection(body, TABLE)).toEqual(`${body.trimEnd()}\n\n${TABLE.join('\n')}\n`);
    });

    it('writes the section alone into an empty body', () => {
      expect(SpecCoverage.replaceSection('', TABLE)).toEqual(`${TABLE.join('\n')}\n`);
    });
  });

  describe('.resolveTitles', () => {
    it('swaps exact title cells in the section only', () => {
      const body = ['Shared a is mentioned', '| `x` | Shared a |', '', ...TABLE, '', '## After', '| `y` | Shared a |'].join('\n');
      const next = SpecCoverage.resolveTitles(body, [{ title: 'Shared a', id: '12' }]);

      expect(next).toEqual(['Shared a is mentioned', '| `x` | Shared a |', '', ...TABLE.map((line) => line.replace(
        '| Shared a |', '| #12 |'
      )), '', '## After', '| `y` | Shared a |'].join('\n'));
    });

    it('leaves waivers and partial matches alone', () => {
      const body = TABLE.join('\n');

      expect(SpecCoverage.resolveTitles(body, [{ title: 'Shared', id: '5' }])).toEqual(body);
    });

    it('returns null without a Coverage section', () => {
      expect(SpecCoverage.resolveTitles('# T\n', [{ title: 'x', id: '1' }])).toBeNull();
    });
  });
});
