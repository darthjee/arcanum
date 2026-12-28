import SpecHubPointer from '../../../../../lib/utils/spec-hub/SpecHubPointer.js';
import { DIR_HUB, FLAT_HUB, body, matchOf, pointer } from '../../../../support/factories/specHubPointer.js';

describe('SpecHubPointer .parse Validation', () => {
  const outside = {
    'a .. segment': 'docs/agents/specs/../secret.md',
    'a ./ segment': 'docs/agents/specs/./topic.md',
    'a // segment': 'docs/agents/specs//topic.md',
    'a trailing /': 'docs/agents/specs/topic/',
    'an absolute path': '/docs/agents/specs/topic.md',
    'a path outside the root': 'docs/agents/plans/topic.md',
    'a leading ./': './docs/agents/specs/topic.md'
  };

  Object.entries(outside).forEach(([label, path]) => {
    it(`rejects ${label} as outside_allowlist`, () => {
      const match = matchOf(`[${path}](${path})`);

      expect(match).toEqual(jasmine.objectContaining({
        text: path, target: path, hub: null, valid: false, reason: 'outside_allowlist'
      }));
    });
  });

  const notHub = {
    'a part path': 'docs/agents/specs/my-topic/flows.md',
    'a nested topic': 'docs/agents/specs/a/b/specs.md',
    'an uppercase topic': 'docs/agents/specs/My-Topic.md',
    'a topic with a leading dash': 'docs/agents/specs/-topic.md',
    'a topic with a double dash': 'docs/agents/specs/my--topic.md',
    'a non-markdown file': 'docs/agents/specs/topic.txt',
    'a path below a flat hub': 'docs/agents/specs/specs.md/x.md'
  };

  Object.entries(notHub).forEach(([label, path]) => {
    it(`rejects ${label} as not_hub_shape`, () => {
      expect(matchOf(`[${path}](${path})`).reason).toEqual('not_hub_shape');
    });
  });

  it('accepts a kebab-case topic with digits', () => {
    expect(matchOf('[docs/agents/specs/v2-flow-3.md](docs/agents/specs/v2-flow-3.md)').valid).toBeTrue();
  });
});

describe('SpecHubPointer .parse Placement', () => {
  it('puts the canonical spot on the first non-blank line without an H1', () => {
    const result = SpecHubPointer.parse(body('', '  ', pointer(DIR_HUB), '', '## Context'));

    expect(result.canonicalIndex).toEqual(2);
    expect(result.match.canonical).toBeTrue();
  });

  it('puts the canonical spot on the first non-blank line after an H1', () => {
    const result = SpecHubPointer.parse(body('# Title', pointer(DIR_HUB)));

    expect(result.canonicalIndex).toEqual(1);
    expect(result.match.canonical).toBeTrue();
  });

  it('skips blank lines after the H1', () => {
    const result = SpecHubPointer.parse(body('', '# Title', '', '', pointer(DIR_HUB), '', '## Context'));

    expect(result.canonicalIndex).toEqual(4);
    expect(result.match.canonical).toBeTrue();
  });

  it('has no canonical spot after an H1 alone', () => {
    expect(SpecHubPointer.parse(body('# Title', '', '')).canonicalIndex).toBeNull();
  });

  it('does not treat a deeper heading as an H1', () => {
    expect(SpecHubPointer.parse(body('## Context', 'text')).canonicalIndex).toEqual(0);
  });

  it('has no canonical spot in an empty body', () => {
    expect(SpecHubPointer.parse('')).toEqual({ match: null, extra: [], canonicalIndex: null });
  });

  it('has no canonical spot in a whitespace-only body', () => {
    expect(SpecHubPointer.parse(' \n\t\n  ').canonicalIndex).toBeNull();
  });

  it('marks a pointer off the canonical spot as non-canonical', () => {
    const result = SpecHubPointer.parse(body('# Title', '', '## Context', pointer(DIR_HUB)));

    expect(result.canonicalIndex).toEqual(2);
    expect(result.match.index).toEqual(3);
    expect(result.match.valid).toBeTrue();
    expect(result.match.canonical).toBeFalse();
  });

  it('reports a second pointer line in extra', () => {
    const result = SpecHubPointer.parse(body(pointer(DIR_HUB), '', pointer(FLAT_HUB), pointer(DIR_HUB)));

    expect(result.match.index).toEqual(0);
    expect(result.extra).toEqual([
      { index: 2, sourceLine: pointer(FLAT_HUB) },
      { index: 3, sourceLine: pointer(DIR_HUB) }
    ]);
  });

  it('keeps an invalid first pointer as the match over a later valid one', () => {
    const result = SpecHubPointer.parse(body(pointer('docs/x.md'), pointer(DIR_HUB)));

    expect(result.match.index).toEqual(0);
    expect(result.match.valid).toBeFalse();
    expect(result.match.reason).toEqual('outside_allowlist');
    expect(result.extra).toEqual([{ index: 1, sourceLine: pointer(DIR_HUB) }]);
  });

  it('does not match a pointer inside the H1 line', () => {
    const result = SpecHubPointer.parse(`# ${pointer(DIR_HUB)}`);

    expect(result.match).toBeNull();
    expect(result.canonicalIndex).toBeNull();
  });
});
