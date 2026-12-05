import SpecHubMetadata from '../../../../lib/utils/spec-hub/SpecHubMetadata.js';

const HUB = [
  '# Spec: Topic',
  '',
  '- **Status:** Ready',
  '- **Origin:** #1',
  '- **Folded by:** #12',
  '',
  '## Goal',
  '',
  'Something.',
  '',
  '## Fold map',
  '',
  '| Part / section | Destination |',
  '| --- | --- |',
  '| hub: Goal | `drop` |',
  '| `resolver.md` | `docs/agents/architecture/x.md` |',
  '| `fold.md` | `drop` (build history) |',
  '| `interaction.md`: A, B | `docs/agents/y.md` |',
  '',
  '## Implementation breakdown',
  '',
  '1. First',
  '2. Second',
  '',
  '```',
  '## not a heading',
  '```',
  '',
  '## Open points',
  '',
  'none'
].join('\n');

describe('SpecHubMetadata', () => {
  describe('.parse', () => {
    it('reads the status, folded by and the fold map', () => {
      const parsed = SpecHubMetadata.parse(HUB);

      expect(parsed.status).toBe('Ready');
      expect(parsed.foldedBy).toBe('#12');
      expect(parsed.foldMap).toEqual([
        { unit: 'hub: Goal', destination: '`drop`', drop: true },
        { unit: '`resolver.md`', destination: '`docs/agents/architecture/x.md`', drop: false },
        { unit: '`fold.md`', destination: '`drop` (build history)', drop: true },
        { unit: '`interaction.md`: A, B', destination: '`docs/agents/y.md`', drop: false }
      ]);
    });

    it('returns an empty fold map when there is no Fold map section', () => {
      const parsed = SpecHubMetadata.parse('# Spec\n\n- **Status:** Draft\n\n## Goal\n\nx\n');

      expect(parsed.foldMap).toEqual([]);
      expect(parsed.foldedBy).toBeNull();
      expect(parsed.status).toBe('Draft');
    });

    it('returns null status when missing', () => {
      expect(SpecHubMetadata.parse('# Spec\n').status).toBeNull();
    });

    it('ignores a fenced fold map table', () => {
      const text = ['## Fold map', '', '```', '| a | b |', '| --- | --- |', '| x | y |', '```'].join('\n');

      expect(SpecHubMetadata.parse(text).foldMap).toEqual([]);
    });

    it('ignores a fenced status bullet', () => {
      const text = ['```', '- **Status:** Ready', '```'].join('\n');

      expect(SpecHubMetadata.parse(text).status).toBeNull();
    });

    it('stops the fold map at the next heading', () => {
      const text = ['## Fold map', '', '| a | b |', '| - | - |', '| x | y |', '', '## Other', '', '| p | q |'].join('\n');

      expect(SpecHubMetadata.parse(text).foldMap).toEqual([{ unit: 'x', destination: 'y', drop: false }]);
    });

    it('handles CRLF line endings', () => {
      const text = '- **Status:** Ready\r\n## Fold map\r\n| a | b |\r\n| - | - |\r\n| x | `drop` |\r\n';
      const parsed = SpecHubMetadata.parse(text);

      expect(parsed.status).toBe('Ready');
      expect(parsed.foldMap).toEqual([{ unit: 'x', destination: '`drop`', drop: true }]);
    });
  });

  describe('.foldIssueNumber', () => {
    it('returns the number for a bare #N', () => {
      expect(SpecHubMetadata.foldIssueNumber('#12')).toBe('12');
    });

    for (const value of ['#12 (x)', '12', '#abc', '#0', '', null, '#12\n#13']) {
      it(`returns null for ${JSON.stringify(value)}`, () => {
        expect(SpecHubMetadata.foldIssueNumber(value)).toBeNull();
      });
    }
  });

  describe('.sectionBody', () => {
    it('returns the body up to the next heading, keeping fenced headings', () => {
      expect(SpecHubMetadata.sectionBody(HUB, 'Implementation breakdown')).toBe(
        '1. First\n2. Second\n\n```\n## not a heading\n```'
      );
    });

    it('returns null when the section is absent', () => {
      expect(SpecHubMetadata.sectionBody(HUB, 'Nope')).toBeNull();
    });

    it('returns an empty string for an empty section at the end', () => {
      expect(SpecHubMetadata.sectionBody('## Implementation breakdown\n', 'Implementation')).toBe('');
    });
  });
});
