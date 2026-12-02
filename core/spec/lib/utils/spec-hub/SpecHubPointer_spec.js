import SpecHubPointer from '../../../../lib/utils/spec-hub/SpecHubPointer.js';

const FLAT_HUB = 'docs/agents/specs/my-topic.md';
const DIR_HUB = 'docs/agents/specs/my-topic/specs.md';

/**
 * Build a pointer line whose link text and target are both `path`.
 * @param {string} path - the hub path.
 * @returns {string} the pointer line.
 */
const pointer = (path) => `**Spec hub:** [${path}](${path})`;

/**
 * Join lines with `\n`.
 * @param {...string} lines - the body lines.
 * @returns {string} the body.
 */
const body = (...lines) => lines.join('\n');

/**
 * Parse a body holding only a pointer line with the given value.
 * @param {string} value - the text after the key.
 * @returns {object} the parsed match.
 */
const matchOf = (value) => SpecHubPointer.parse(`**Spec hub:** ${value}`).match;

describe('SpecHubPointer', () => {
  describe('.parse', () => {
    describe('Format', () => {
      it('accepts the flat hub shape as valid', () => {
        const result = SpecHubPointer.parse(pointer(FLAT_HUB));

        expect(result.match).toEqual({
          index: 0,
          sourceLine: pointer(FLAT_HUB),
          normalized: pointer(FLAT_HUB),
          text: FLAT_HUB,
          target: FLAT_HUB,
          hub: FLAT_HUB,
          valid: true,
          reason: null,
          canonical: true
        });
        expect(result.extra).toEqual([]);
        expect(result.canonicalIndex).toEqual(0);
      });

      it('accepts the directory hub shape as valid', () => {
        const { match } = SpecHubPointer.parse(pointer(DIR_HUB));

        expect(match.valid).toBeTrue();
        expect(match.hub).toEqual(DIR_HUB);
      });

      it('returns no match for a body without a pointer', () => {
        const result = SpecHubPointer.parse(body('## Context', 'text'));

        expect(result).toEqual({ match: null, extra: [], canonicalIndex: 0 });
      });

      it('does not match a near-miss key with no space', () => {
        expect(SpecHubPointer.parse(`**Spec hub:**[${FLAT_HUB}](${FLAT_HUB})`).match).toBeNull();
      });

      it('does not match a lowercase key', () => {
        expect(SpecHubPointer.parse(`**spec hub:** [${FLAT_HUB}](${FLAT_HUB})`).match).toBeNull();
      });

      it('does not match an indented pointer', () => {
        expect(SpecHubPointer.parse(`  ${pointer(FLAT_HUB)}`).match).toBeNull();
      });

      it('does not match a quoted pointer', () => {
        expect(SpecHubPointer.parse(`> ${pointer(FLAT_HUB)}`).match).toBeNull();
      });

      it('treats a non-string body as empty', () => {
        expect(SpecHubPointer.parse(undefined)).toEqual({ match: null, extra: [], canonicalIndex: null });
        expect(SpecHubPointer.parse(null)).toEqual({ match: null, extra: [], canonicalIndex: null });
      });
    });

    describe('Value rules', () => {
      it('flags text that differs from the target', () => {
        const match = matchOf(`[${FLAT_HUB}](${DIR_HUB})`);

        expect(match).toEqual(jasmine.objectContaining({
          text: FLAT_HUB, target: DIR_HUB, hub: null, valid: false, reason: 'text_target_mismatch'
        }));
      });

      it('flags text after the link as trailing text', () => {
        const match = matchOf(`[${FLAT_HUB}](${FLAT_HUB}) see also`);

        expect(match).toEqual(jasmine.objectContaining({
          text: FLAT_HUB, target: FLAT_HUB, hub: null, valid: false, reason: 'trailing_text'
        }));
      });

      it('flags a value with no link as malformed', () => {
        const match = matchOf(FLAT_HUB);

        expect(match).toEqual(jasmine.objectContaining({
          text: null, target: null, hub: null, valid: false, reason: 'malformed_link'
        }));
      });

      it('flags a link with a title as malformed', () => {
        expect(matchOf(`[${FLAT_HUB}](${FLAT_HUB} "title")`).reason).toEqual('malformed_link');
      });

      it('flags a link with angle brackets as malformed', () => {
        expect(matchOf(`[${FLAT_HUB}](<${FLAT_HUB}>)`).reason).toEqual('malformed_link');
      });

      it('flags an empty link text as malformed', () => {
        expect(matchOf(`[](${FLAT_HUB})`).reason).toEqual('malformed_link');
      });

      it('does not treat a CRLF ending as trailing text', () => {
        const line = `${pointer(FLAT_HUB)}\r`;
        const { match } = SpecHubPointer.parse(`${line}\n\n## Context\r\n`);

        expect(match.valid).toBeTrue();
        expect(match.sourceLine).toEqual(pointer(FLAT_HUB));
        expect(match.normalized).toEqual(pointer(FLAT_HUB));
      });

      it('does not treat trailing whitespace as trailing text, and keeps it in sourceLine', () => {
        const { match } = SpecHubPointer.parse(`${pointer(FLAT_HUB)}  \t`);

        expect(match.valid).toBeTrue();
        expect(match.sourceLine).toEqual(`${pointer(FLAT_HUB)}  \t`);
        expect(match.normalized).toEqual(pointer(FLAT_HUB));
      });
    });

    describe('Validation', () => {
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

    describe('Placement', () => {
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

    describe('Parser (fences)', () => {
      it('skips a pointer inside a backtick fence', () => {
        const result = SpecHubPointer.parse(body('```markdown', pointer(DIR_HUB), '```'));

        expect(result.match).toBeNull();
      });

      it('skips a pointer inside a tilde fence', () => {
        const result = SpecHubPointer.parse(body('~~~', pointer(DIR_HUB), '~~~'));

        expect(result.match).toBeNull();
      });

      it('matches a pointer after a closed fence', () => {
        const result = SpecHubPointer.parse(body('```', pointer(FLAT_HUB), '```', pointer(DIR_HUB)));

        expect(result.match.index).toEqual(3);
        expect(result.match.hub).toEqual(DIR_HUB);
        expect(result.extra).toEqual([]);
      });

      it('closes a fence with a longer closing run', () => {
        const result = SpecHubPointer.parse(body('```', '```` ', pointer(DIR_HUB)));

        expect(result.match.index).toEqual(2);
      });

      it('does not close a fence with a shorter closing run', () => {
        const result = SpecHubPointer.parse(body('````', '```', pointer(DIR_HUB)));

        expect(result.match).toBeNull();
      });

      it('does not close a backtick fence with tildes', () => {
        const result = SpecHubPointer.parse(body('```', '~~~', pointer(DIR_HUB)));

        expect(result.match).toBeNull();
      });

      it('does not close a fence with a line that has an info string', () => {
        const result = SpecHubPointer.parse(body('```', '``` js', pointer(DIR_HUB)));

        expect(result.match).toBeNull();
      });

      it('hides every pointer after an unclosed fence', () => {
        const result = SpecHubPointer.parse(body(pointer(DIR_HUB), '~~~', pointer(FLAT_HUB)));

        expect(result.match.index).toEqual(0);
        expect(result.extra).toEqual([]);
      });

      it('honours a fence indented by up to three spaces', () => {
        const result = SpecHubPointer.parse(body('   ```', pointer(DIR_HUB), '   ```'));

        expect(result.match).toBeNull();
      });

      it('does not open a fence indented by four spaces', () => {
        const result = SpecHubPointer.parse(body('    ```', pointer(DIR_HUB)));

        expect(result.match.index).toEqual(1);
      });

      it('does not open a backtick fence whose info string has a backtick', () => {
        const result = SpecHubPointer.parse(body('``` a`b', pointer(DIR_HUB)));

        expect(result.match.index).toEqual(1);
      });

      it('opens a tilde fence whose info string has a backtick', () => {
        const result = SpecHubPointer.parse(body('~~~ a`b', pointer(DIR_HUB)));

        expect(result.match).toBeNull();
      });

      it('ignores fences when finding the canonical spot', () => {
        const result = SpecHubPointer.parse(body('```', pointer(DIR_HUB), '```'));

        expect(result.canonicalIndex).toEqual(0);
      });

      it('handles a CRLF body with fences', () => {
        const result = SpecHubPointer.parse(['```', pointer(FLAT_HUB), '```', pointer(DIR_HUB), ''].join('\r\n'));

        expect(result.match.index).toEqual(3);
        expect(result.match.valid).toBeTrue();
      });
    });
  });

  describe('.format', () => {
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

  describe('.insert', () => {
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
});
