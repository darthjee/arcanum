import SpecHubPointer from '../../../../../lib/utils/spec-hub/SpecHubPointer.js';
import { DIR_HUB, FLAT_HUB, body, pointer } from '../../../../support/factories/specHubPointer.js';

describe('SpecHubPointer .format', () => {
  [FLAT_HUB, DIR_HUB].forEach((hub) => {
    it(`builds a pointer line for ${hub} that parses as valid and canonical`, () => {
      const line = SpecHubPointer.format(hub);
      const { match } = SpecHubPointer.parse(line);

      expect(line).toEqual(`**Spec hub:** [${hub}](${hub})`);
      expect(match.valid).toBeTrue();
      expect(match.canonical).toBeTrue();
      expect(match.hub).toEqual(hub);
    });
  });

  it('throws on a path outside the allowlist', () => {
    expect(() => SpecHubPointer.format('docs/agents/specs/../x.md'))
      .toThrowError(/docs\/agents\/specs\/\.\.\/x\.md.*outside_allowlist/);
  });

  it('throws on a path that is not a hub shape', () => {
    expect(() => SpecHubPointer.format('docs/agents/specs/my-topic/flows.md'))
      .toThrowError(/not_hub_shape/);
  });

  it('throws on a path that breaks the link syntax', () => {
    expect(() => SpecHubPointer.format('docs/agents/specs/a b.md')).toThrowError(/malformed_link/);
  });
});

describe('SpecHubPointer .insert', () => {
  const line = pointer(DIR_HUB);

  /**
   * Assert `parse` reads the inserted line back as the canonical match.
   * @param {string} result - the body returned by `insert`.
   */
  const expectCanonical = (result) => {
    const parsed = SpecHubPointer.parse(result);

    expect(parsed.match.index).toEqual(parsed.canonicalIndex);
    expect(parsed.match.canonical).toBeTrue();
    expect(parsed.match.sourceLine).toEqual(line);
    expect(parsed.match.valid).toBeTrue();
  };

  it('inserts after an H1 followed by content', () => {
    const result = SpecHubPointer.insert(body('# Title', '', '## Context', 'text'), line);

    expect(result).toEqual(body('# Title', '', line, '', '## Context', 'text'));
    expectCanonical(result);
  });

  it('inserts before the first non-blank line without an H1', () => {
    const result = SpecHubPointer.insert(body('', '## Context', 'text'), line);

    expect(result).toEqual(body('', line, '', '## Context', 'text'));
    expectCanonical(result);
  });

  it('appends after an H1 alone', () => {
    const result = SpecHubPointer.insert('# Title', line);

    expect(result).toEqual(body('# Title', '', line));
    expectCanonical(result);
  });

  it('appends after an H1 followed only by blank lines, keeping a final newline', () => {
    const result = SpecHubPointer.insert('# Title\n\n', line);

    expect(result).toEqual(`# Title\n\n${line}\n`);
    expectCanonical(result);
  });

  it('returns the line alone for an empty body', () => {
    expect(SpecHubPointer.insert('', line)).toEqual(line);
    expectCanonical(SpecHubPointer.insert('', line));
  });

  it('returns the line alone for a whitespace-only body', () => {
    expect(SpecHubPointer.insert(' \n\t\n', line)).toEqual(line);
  });

  it('returns the line alone for a non-string body', () => {
    expect(SpecHubPointer.insert(undefined, line)).toEqual(line);
  });

  it('keeps CRLF line endings', () => {
    const result = SpecHubPointer.insert('# Title\r\n\r\n## Context\r\n', line);

    expect(result).toEqual(`# Title\r\n\r\n${line}\r\n\r\n## Context\r\n`);
    expectCanonical(result);
  });

  it('keeps CRLF line endings after an H1 alone', () => {
    const result = SpecHubPointer.insert('# Title\r\n', line);

    expect(result).toEqual(`# Title\r\n\r\n${line}\r\n`);
    expectCanonical(result);
  });

  it('keeps an existing fenced copy of the pointer', () => {
    const original = body('# Title', '', '```', line, '```');
    const result = SpecHubPointer.insert(original, line);

    expect(result).toEqual(body('# Title', '', line, '', '```', line, '```'));
    expectCanonical(result);
    expect(SpecHubPointer.parse(result).extra).toEqual([]);
  });
});
