import LabelApplicator from '../../../../lib/utils/issue/LabelApplicator.js';
import { fakeExecFileAsync as fakeCommandExecFileAsync, subcommand } from '../../../support/utils/fakeExecFileAsync.js';

const REPO_REF = 'darthjee/arcanum';

/**
 * Build a fake `execFileAsync` implementation that answers each `gh`
 * subcommand based on its argument shape.
 * @param {object} [opts] - behavior overrides.
 * @param {string[]} [opts.parentLabels] - labels returned by the parent
 *   `gh issue view --json labels` lookup.
 * @param {boolean} [opts.parentLabelsFail] - reject the labels lookup.
 * @param {boolean} [opts.editFail] - reject the `gh issue edit` call.
 * @returns {Function} a jasmine spy usable as `execFileAsync`.
 */
function fakeExecFileAsync({ parentLabels = [], parentLabelsFail = false, editFail = false } = {}) {
  return fakeCommandExecFileAsync('gh', [
    {
      match: (args) => subcommand('issue', 'view')(args) && args.includes('labels'),
      respond: () => {
        if (parentLabelsFail) {
          throw new Error('gh: could not fetch labels');
        }

        return { stdout: `${parentLabels.join('\n')}\n` };
      }
    },
    {
      match: subcommand('issue', 'edit'),
      respond: () => {
        if (editFail) {
          throw new Error('gh: could not apply labels');
        }

        return { stdout: '' };
      }
    }
  ]);
}

/**
 * Arrange and run `LabelApplicator#apply('1', '42', REPO_REF)` against a
 * fresh fake `execFileAsync`, with `process.stderr.write` spied on.
 * @param {object} fakeOptions - forwarded to `fakeExecFileAsync`.
 * @returns {Promise<Function>} the spy used as `execFileAsync`.
 */
async function runApply(fakeOptions) {
  const execFileAsync = fakeExecFileAsync(fakeOptions);
  const labelApplicator = new LabelApplicator({ execFileAsync });

  spyOn(process.stderr, 'write');

  await labelApplicator.apply('1', '42', REPO_REF);

  return execFileAsync;
}

describe('LabelApplicator', () => {
  describe('#apply', () => {
    describe('parent label lookup failure fallback', () => {
      it('applies only Spawned and does not throw', async () => {
        const execFileAsync = await runApply({ parentLabelsFail: true });

        const editCall = execFileAsync.calls.all().find((call) => call.args[1][1] === 'edit');

        expect(editCall.args[1]).toEqual(['issue', 'edit', '42', '-R', REPO_REF, '--add-label', 'Spawned']);
        expect(process.stderr.write).toHaveBeenCalledWith(
          jasmine.stringContaining(
            'Warning: could not fetch labels from parent issue #1 on darthjee/arcanum: gh: could not fetch labels — applying only \'Spawned\''
          )
        );
      });
    });

    describe('label filtering', () => {
      it('strips pipeline tags, keeps non-pipeline labels, and always adds Spawned once', async () => {
        const execFileAsync = await runApply({ parentLabels: ['Refined', 'Ready', 'Feature', 'Bug'] });

        const editCall = execFileAsync.calls.all().find((call) => call.args[1][1] === 'edit');

        expect(editCall.args[1]).toEqual([
          'issue', 'edit', '42', '-R', REPO_REF,
          '--add-label', 'Feature', '--add-label', 'Bug', '--add-label', 'Spawned'
        ]);
      });
    });

    describe('Epic carryover', () => {
      it('drops Epic from the parent labels, keeping non-pipeline labels', async () => {
        const execFileAsync = await runApply({ parentLabels: ['Epic', 'Bug'] });

        const editCall = execFileAsync.calls.all().find((call) => call.args[1][1] === 'edit');

        expect(editCall.args[1]).toEqual([
          'issue', 'edit', '42', '-R', REPO_REF, '--add-label', 'Bug', '--add-label', 'Spawned'
        ]);
      });
    });

    describe('Needs Input carryover', () => {
      it('drops Needs Input from the parent labels', async () => {
        const execFileAsync = await runApply({ parentLabels: ['Needs Input', 'Bug'] });

        const editCall = execFileAsync.calls.all().find((call) => call.args[1][1] === 'edit');

        expect(editCall.args[1]).toEqual([
          'issue', 'edit', '42', '-R', REPO_REF, '--add-label', 'Bug', '--add-label', 'Spawned'
        ]);
      });
    });

    describe('spec type labels', () => {
      it('strips type labels (any casing) and pipeline tags, keeping Feature and Spawned', async () => {
        const execFileAsync = await runApply({
          parentLabels: ['Spec Split', 'spec fold', 'Planning', 'Feature']
        });

        const editCall = execFileAsync.calls.all().find((call) => call.args[1][1] === 'edit');

        expect(editCall.args[1]).toEqual([
          'issue', 'edit', '42', '-R', REPO_REF, '--add-label', 'Feature', '--add-label', 'Spawned'
        ]);
      });
    });

    describe('edit failure', () => {
      it('warns to stderr and does not throw', async () => {
        await runApply({ editFail: true });

        expect(process.stderr.write).toHaveBeenCalledWith(
          'Warning: could not apply labels to issue #42 on darthjee/arcanum\n'
        );
      });
    });
  });
});
