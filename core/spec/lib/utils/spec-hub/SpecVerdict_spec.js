import SpecVerdict from '../../../../lib/utils/spec-hub/SpecVerdict.js';

const HUB = 'docs/agents/specs/my-topic/specs.md';
const PART = 'docs/agents/specs/my-topic/part.md';
const SHA = 'abcdef0123456789';

/**
 * @param {object} fields - evidence fields to override.
 * @returns {object} one path's evidence.
 */
const evidence = (fields = {}) => ({
  history: 'none', commit: null, renamed_to: null, folded_into: [], ...fields
});

/**
 * @param {string[]} missing - the missing paths.
 * @param {object} byPath - the evidence by path.
 * @returns {object} a `partial` result.
 */
const result = (missing, byPath) => ({
  state: 'not_ready', reason: 'missing', hub: HUB, missing_parts: missing, evidence: byPath
});

describe('SpecVerdict', () => {
  describe('.message', () => {
    it('says spec generation has not run for a path that never existed', () => {
      expect(SpecVerdict.message(result([HUB], { [HUB]: evidence() }), null)).toEqual(
        `the issue declares a spec at \`${HUB}\` and it does not exist; spec generation has not run yet`
      );
    });

    it('names the deleting commit, shortened', () => {
      const body = result([HUB], { [HUB]: evidence({ history: 'deleted', commit: SHA }) });

      expect(SpecVerdict.message(body, null)).toContain('it was deleted in `abcdef0`');
    });

    it('names the rename target over a deletion', () => {
      const body = result([HUB], {
        [HUB]: evidence({ history: 'deleted', commit: SHA, renamed_to: 'docs/agents/specs/new.md' })
      });

      expect(SpecVerdict.message(body, null)).toContain('it was renamed to `docs/agents/specs/new.md`');
    });

    it('says the history is unavailable', () => {
      const body = result([HUB], { [HUB]: evidence({ history: 'unknown' }) });

      expect(SpecVerdict.message(body, null)).toContain('its history is unavailable');
    });

    it('lists the distinct fold targets once', () => {
      const folded = [{ file: 'a.md' }, { file: 'a.md' }, { file: 'b.md' }];
      const body = result([HUB], { [HUB]: evidence({ folded_into: folded }) });

      expect(SpecVerdict.message(body, null)).toContain('; content folded into `a.md`, `b.md`');
    });

    it('joins the verdicts of several missing parts', () => {
      const body = result([HUB, PART], { [HUB]: evidence(), [PART]: evidence({ history: 'unknown' }) });

      expect(SpecVerdict.message(body, null)).toContain(' | ');
    });

    it('explains an invalid pointer by its hub when it has one', () => {
      const body = { reason: 'invalid', hub: HUB, source_line: '' };

      expect(SpecVerdict.message(body, 'the hub is a symlink')).toEqual(
        `the issue declares a spec at \`${HUB}\` and it is invalid: the hub is a symlink`
      );
    });

    it('explains an invalid pointer by its link text otherwise', () => {
      const body = { reason: 'invalid', hub: null, source_line: '**Spec hub:** [docs/x.md](docs/y.md)' };

      expect(SpecVerdict.message(body, 'the link text and target differ')).toContain('a spec at `docs/x.md`');
    });

    it('explains an invalid pointer by its whole value when it is not a link', () => {
      const body = { reason: 'invalid', hub: null, source_line: '**Spec hub:** nothing' };

      expect(SpecVerdict.message(body, 'x')).toContain('a spec at `nothing`');
    });
  });

  describe('.claim', () => {
    it('opens the contradiction', () => {
      expect(SpecVerdict.claim('a.md')).toEqual('the issue declares a spec at `a.md` and');
    });
  });
});
