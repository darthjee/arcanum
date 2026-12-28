import SpecHubPointer from '../../../../../lib/utils/spec-hub/SpecHubPointer.js';
import { DIR_HUB, FLAT_HUB, body, pointer } from '../../../../support/factories/specHubPointer.js';

describe('SpecHubPointer .parse Parser (fences)', () => {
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
