import PlanRecoveryMenu from '../../../../lib/utils/spec-hub/PlanRecoveryMenu.js';

const HUB = 'docs/agents/specs/my-topic/specs.md';
const OTHER_HUB = 'docs/agents/specs/other-topic/specs.md';
const SUMMARY = `spec changed since planning: ${HUB}; run /plan-issue 7 to re-plan or re-stamp`;
const OLD = `sha256:${'a'.repeat(64)}`;
const NEW = `sha256:${'b'.repeat(64)}`;
const ESC = String.fromCharCode(27);

/**
 * @param {string} hub - the issue's hub.
 * @returns {object} a `ready` result.
 */
const ready = (hub) => ({ state: 'ready', hub, parts: [], warnings: [] });

const NONE = { state: 'none', hub: null, parts: [], warnings: [] };

describe('PlanRecoveryMenu', () => {
  describe('.kind and .build', () => {
    [
      ['row 3: the issue declares no spec, the plan names one', NONE,
        { hub: HUB, stamped: OLD, revision: OLD, drift: 'none' }, 'hub',
        `the plan was written against ${HUB}; the issue now declares no spec`],
      ['row 4: the plan names no spec', ready(HUB), { drift: 'no_spec' }, 'hub',
        `the plan was written without a spec; the issue now declares ${HUB}`],
      ['row 5: the plan names another hub', ready(HUB),
        { hub: OTHER_HUB, stamped: OLD, revision: OLD, drift: 'none' }, 'hub',
        `the plan was written against ${OTHER_HUB}; the issue now declares ${HUB}`],
      ['row 6c: same hub, revision changed', ready(HUB),
        { hub: HUB, stamped: OLD, revision: NEW, drift: 'changed' }, 'revision',
        `the spec at ${HUB} changed since the plan was stamped (${OLD} -> ${NEW})`],
      ['row 6d: same hub, missing', ready(HUB), { hub: HUB, stamped: OLD, drift: 'missing' }, 'hub',
        `the spec at ${HUB} the plan was written against is missing`]
    ].forEach(([title, result, plan, kind, detail]) => {
      describe(title, () => {
        it(`is KIND=${kind}`, () => {
          expect(PlanRecoveryMenu.kind(result, plan)).toEqual(kind);
        });

        it('shows the summary and what went stale', () => {
          expect(PlanRecoveryMenu.build({ summary: SUMMARY, result, plan }).messages).toEqual([SUMMARY, detail]);
        });

        it(`offers ${kind === 'revision' ? 'restamp' : 'no restamp'}`, () => {
          const expected = kind === 'revision' ? ['replan', 'restamp', 'keep', 'chat'] : ['replan', 'keep', 'chat'];

          expect(PlanRecoveryMenu.build({ summary: SUMMARY, result, plan }).choices).toEqual(expected);
        });
      });
    });
  });

  describe('.label', () => {
    it('labels every choice', () => {
      ['replan', 'restamp', 'keep', 'chat'].forEach((choice) => {
        expect(PlanRecoveryMenu.label(choice)).toEqual(jasmine.any(String));
      });
    });

    it('names re-plan and re-stamp', () => {
      expect(PlanRecoveryMenu.label('replan')).toMatch(/^Re-plan\b/);
      expect(PlanRecoveryMenu.label('restamp')).toMatch(/^Re-stamp\b/);
    });
  });

  describe('.pick', () => {
    const menu = { choices: ['replan', 'restamp', 'keep', 'chat'] };

    it('takes an option number', () => {
      expect(PlanRecoveryMenu.pick(menu, '2')).toEqual('restamp');
    });

    it('takes an option name, in any case and with a dash', () => {
      expect(PlanRecoveryMenu.pick(menu, 'Re-Plan')).toEqual('replan');
    });

    it('re-asks on an out-of-range number or an unknown name', () => {
      expect(PlanRecoveryMenu.pick(menu, '9')).toBeUndefined();
      expect(PlanRecoveryMenu.pick(menu, 'abort')).toBeUndefined();
    });

    it('does not pick restamp when it is not offered', () => {
      expect(PlanRecoveryMenu.pick({ choices: ['replan', 'keep', 'chat'] }, 'restamp')).toBeUndefined();
    });
  });

  describe('.clean and .cleanBlock', () => {
    it('strip control characters from a line', () => {
      expect(PlanRecoveryMenu.clean(`a${ESC}[2Jb\nc`)).toEqual('a[2Jb c');
    });

    it('remove escape sequences from a block, keeping newlines', () => {
      expect(PlanRecoveryMenu.cleanBlock(`+a${ESC}[31mred\n-b\n`)).toEqual('+ared\n-b\n');
    });
  });
});
