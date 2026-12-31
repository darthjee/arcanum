import SpecFoldMap from '../../../../lib/utils/spec-hub/SpecFoldMap.js';

const HUB = [
  '# Spec',
  '',
  '## Goal',
  '',
  '```',
  '## Not a heading',
  '```',
  '',
  '## Parts',
  '',
  '- [a](a.md)',
  '',
  '## Scope',
  '',
  '### Detail',
  '',
  '## Fold map',
  ''
].join('\n');

describe('SpecFoldMap', () => {
  describe('.hubSections', () => {
    it('lists the ## headings except Parts and Fold map, ignoring fenced code', () => {
      expect(SpecFoldMap.hubSections(HUB)).toEqual(['Goal', 'Scope']);
    });
  });

  describe('.partSections', () => {
    it('lists every ## heading, ignoring fenced code and deeper headings', () => {
      expect(SpecFoldMap.partSections(HUB)).toEqual(['Goal', 'Parts', 'Scope', 'Fold map']);
    });
  });

  describe('.parseLabel', () => {
    it('parses a whole part', () => {
      expect(SpecFoldMap.parseLabel('`a.md`')).toEqual({ kind: 'part', part: 'a.md' });
    });

    it('parses a part mapped by section', () => {
      expect(SpecFoldMap.parseLabel('`a.md`: One, Two words')).toEqual({
        kind: 'part-sections', part: 'a.md', sections: ['One', 'Two words']
      });
    });

    it('parses hub sections', () => {
      expect(SpecFoldMap.parseLabel('hub: Goal, Scope')).toEqual({ kind: 'hub', sections: ['Goal', 'Scope'] });
    });

    for (const unit of ['a.md', '`a.md`:', 'hub:', 'hub Goal', '', undefined, 'other: Goal']) {
      it(`marks ${JSON.stringify(unit)} invalid`, () => {
        expect(SpecFoldMap.parseLabel(unit)).toEqual({ kind: 'invalid' });
      });
    }
  });

  describe('.gaps', () => {
    const parts = [{ name: 'a.md', text: '# A\n\n## One\n\n## Two\n' }];
    const rows = (...units) => units.map((unit) => ({ unit, destination: '`drop`', drop: true }));

    it('reports nothing for a complete map, drop rows included', () => {
      expect(SpecFoldMap.gaps({ hubText: HUB, parts, foldMap: rows('hub: Goal, Scope', '`a.md`') })).toEqual([]);
    });

    it('reports an unmapped part', () => {
      expect(SpecFoldMap.gaps({ hubText: HUB, parts, foldMap: rows('hub: Goal, Scope') }))
        .toEqual(['part a.md has no fold map row']);
    });

    it('reports an unmapped hub section', () => {
      expect(SpecFoldMap.gaps({ hubText: HUB, parts, foldMap: rows('hub: Goal', '`a.md`') }))
        .toEqual(['hub section "Scope" has no fold map row']);
    });

    it('reports a section of a part mapped by section', () => {
      expect(SpecFoldMap.gaps({ hubText: HUB, parts, foldMap: rows('hub: Goal, Scope', '`a.md`: One') }))
        .toEqual(['section "Two" of part a.md has no fold map row']);
    });

    it('accepts a part mapped by several section rows', () => {
      expect(SpecFoldMap.gaps({
        hubText: HUB, parts, foldMap: rows('hub: Goal', 'hub: Scope', '`a.md`: One', '`a.md`: Two')
      })).toEqual([]);
    });

    it('does not check the sections of an unreadable part', () => {
      expect(SpecFoldMap.gaps({
        hubText: HUB, parts: [{ name: 'a.md', text: null }], foldMap: rows('hub: Goal, Scope', '`a.md`: One')
      })).toEqual([]);
    });

    it('lists parts, then hub sections, then part sections', () => {
      const result = SpecFoldMap.gaps({
        hubText: HUB,
        parts: [...parts, { name: 'b.md', text: '' }],
        foldMap: rows('`a.md`: One')
      });

      expect(result).toEqual([
        'part b.md has no fold map row',
        'hub section "Goal" has no fold map row',
        'hub section "Scope" has no fold map row',
        'section "Two" of part a.md has no fold map row'
      ]);
    });

    it('needs only hub rows for a single-file hub', () => {
      expect(SpecFoldMap.gaps({ hubText: HUB, parts: [], foldMap: rows('hub: Goal, Scope') })).toEqual([]);
    });
  });

  describe('.gaps with commas in headings', () => {
    const hubText = '## Goal\n\n## Access, credentials,rate limits and logging\n';
    const parts = [{ name: 'a.md', text: '## One\n\n## Two, three\n' }];
    const rows = (...units) => units.map((unit) => ({ unit, destination: '`drop`', drop: true }));
    const check = (...units) => SpecFoldMap.gaps({ hubText, parts, foldMap: rows(...units) });

    it('covers hub and part headings containing commas', () => {
      expect(check(
        'hub: Goal', 'hub: Access, credentials, rate limits and logging', '`a.md`: One', '`a.md`: Two, three'
      )).toEqual([]);
    });

    it('lets such headings share a row with other sections', () => {
      expect(check('hub: Access, credentials, rate limits and logging, Goal', '`a.md`: One, Two, three'))
        .toEqual([]);
    });

    it('still reports a comma heading no row names', () => {
      expect(check('hub: Goal', '`a.md`: One')).toEqual([
        'hub section "Access, credentials,rate limits and logging" has no fold map row',
        'section "Two, three" of part a.md has no fold map row'
      ]);
    });

    it('does not join segments across rows', () => {
      expect(check('hub: Goal', 'hub: Access, credentials, rate limits and logging', '`a.md`: One, Two', '`a.md`: three'))
        .toEqual(['section "Two, three" of part a.md has no fold map row']);
    });

    it('takes the longest heading when headings overlap', () => {
      const overlapping = '## A\n\n## B\n\n## A, B\n';

      expect(SpecFoldMap.gaps({ hubText: overlapping, parts: [], foldMap: rows('hub: A, B') })).toEqual([
        'hub section "A" has no fold map row',
        'hub section "B" has no fold map row'
      ]);
    });

    it('reads hub rows against the hub headings only', () => {
      expect(SpecFoldMap.gaps({
        hubText: '## Two\n\n## three\n', parts, foldMap: rows('hub: Two, three', '`a.md`')
      })).toEqual([]);
    });
  });

  describe('.destinationPaths', () => {
    it('returns the paths joined by "and", without notes', () => {
      expect(SpecFoldMap.destinationPaths('`docs/agents/a.md` (see `docs/x.md`) and `docs/agents/b.md`'))
        .toEqual(['docs/agents/a.md', 'docs/agents/b.md']);
    });

    it('strips a fragment', () => {
      expect(SpecFoldMap.destinationPaths('`docs/agents/a.md#intro`')).toEqual(['docs/agents/a.md']);
    });

    it('returns nothing for a drop cell', () => {
      expect(SpecFoldMap.destinationPaths('`drop` (not durable)')).toEqual([]);
    });
  });

  describe('.destinationProblem', () => {
    it('accepts a path under docs/agents, existing or not', () => {
      expect(SpecFoldMap.destinationProblem('docs/agents/architecture/not-yet.md')).toBeNull();
      expect(SpecFoldMap.destinationProblem('docs/agents/specs.md')).toBeNull();
    });

    it('refuses a path outside docs/agents', () => {
      expect(SpecFoldMap.destinationProblem('README.md')).toContain('not under docs/agents/');
    });

    it('refuses an absolute path', () => {
      expect(SpecFoldMap.destinationProblem('/docs/agents/a.md')).toContain('absolute');
    });

    it('refuses a .. segment', () => {
      expect(SpecFoldMap.destinationProblem('docs/agents/../../x.md')).toContain('..');
    });

    it('refuses a path under docs/agents/specs/', () => {
      expect(SpecFoldMap.destinationProblem('docs/agents/specs/topic.md')).toContain('docs/agents/specs/');
    });
  });
});
