import SpecTypeLabelApplier from '../../../../lib/utils/spec-hub/SpecTypeLabelApplier.js';

const REPO_REF = 'darthjee/arcanum';

/**
 * Build a recording fake `execFileAsync` for `gh`.
 * @param {object} [opts] - behavior overrides.
 * @param {string[]} [opts.repoLabels] - names `gh label list` returns.
 * @param {string} [opts.failOn] - `label list`, `label create` or `issue edit`
 *   to reject.
 * @returns {{fn: Function, calls: Array<Array<string>>}} the fake and its calls.
 */
function fakeGh({ repoLabels = [], failOn = null } = {}) {
  const calls = [];
  const fn = async (command, args) => {
    calls.push(args);
    const step = `${args[0]} ${args[1]}`;

    if (step === failOn) {
      throw new Error(`boom ${step}`);
    }

    return { stdout: step === 'label list' ? `${repoLabels.join('\n')}\n` : '' };
  };

  return { fn, calls };
}

/**
 * Select the recorded calls of one `gh` subcommand.
 * @param {Array<Array<string>>} calls - recorded argument arrays.
 * @param {string} step - e.g. `label create`.
 * @returns {Array<Array<string>>} the matching calls.
 */
const callsOf = (calls, step) => calls.filter((args) => `${args[0]} ${args[1]}` === step);

describe('SpecTypeLabelApplier', () => {
  describe('#apply', () => {
    describe('when the label is missing', () => {
      it('lists, creates with the canonical colour, then edits', async () => {
        const { fn, calls } = fakeGh({ repoLabels: ['bug'] });
        const result = await new SpecTypeLabelApplier({ execFileAsync: fn })
          .apply(42, 'implementation', REPO_REF);

        expect(calls).toEqual([
          ['label', 'list', '-R', REPO_REF, '--limit', '1000', '--json', 'name', '-q', '.[].name'],
          ['label', 'create', 'Spec Implementation', '-R', REPO_REF, '--color', '5fc4cf'],
          ['issue', 'edit', '42', '-R', REPO_REF, '--add-label', 'Spec Implementation']
        ]);
        expect(result).toEqual({ label: 'Spec Implementation', created: true });
      });
    });

    describe('when the label exists with a different case', () => {
      it('does not create or edit the label, and uses the existing spelling', async () => {
        const { fn, calls } = fakeGh({ repoLabels: ['bug', 'spec split'] });
        const result = await new SpecTypeLabelApplier({ execFileAsync: fn })
          .apply('7', 'implementation_split', REPO_REF);

        expect(callsOf(calls, 'label create')).toEqual([]);
        expect(callsOf(calls, 'label edit')).toEqual([]);
        expect(callsOf(calls, 'issue edit')).toEqual([
          ['issue', 'edit', '7', '-R', REPO_REF, '--add-label', 'spec split']
        ]);
        expect(result).toEqual({ label: 'spec split', created: false });
      });
    });

    describe('when applying twice on one instance', () => {
      it('lists once and does not create the label again', async () => {
        const { fn, calls } = fakeGh();
        const applier = new SpecTypeLabelApplier({ execFileAsync: fn });

        const first = await applier.apply('1', 'fold', REPO_REF);
        const second = await applier.apply('2', 'fold', REPO_REF);

        expect(callsOf(calls, 'label list').length).toBe(1);
        expect(callsOf(calls, 'label create').length).toBe(1);
        expect(callsOf(calls, 'issue edit').length).toBe(2);
        expect(first.created).toBe(true);
        expect(second).toEqual({ label: 'Spec Fold', created: false });
      });
    });

    describe('with an unknown type', () => {
      it('throws before any gh call', async () => {
        const { fn, calls } = fakeGh();

        await expectAsync(new SpecTypeLabelApplier({ execFileAsync: fn }).apply('1', 'bogus', REPO_REF))
          .toBeRejectedWithError(/bogus/);
        expect(calls).toEqual([]);
      });
    });

    describe('when a gh step fails', () => {
      ['label list', 'label create', 'issue edit'].forEach((step) => {
        it(`rejects with a message naming "${step}", the label and the issue`, async () => {
          const { fn } = fakeGh({ failOn: step });

          await expectAsync(new SpecTypeLabelApplier({ execFileAsync: fn }).apply('9', 'generation', REPO_REF))
            .toBeRejectedWithError(new RegExp(`gh ${step} failed for label "Spec Generation" on issue #9: boom ${step}`));
        });
      });
    });
  });
});
