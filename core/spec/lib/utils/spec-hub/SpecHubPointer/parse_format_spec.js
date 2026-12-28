import SpecHubPointer from '../../../../../lib/utils/spec-hub/SpecHubPointer.js';
import { DIR_HUB, FLAT_HUB, body, matchOf, pointer } from '../../../../support/factories/specHubPointer.js';

describe('SpecHubPointer .parse Format', () => {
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

describe('SpecHubPointer .parse Value rules', () => {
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
