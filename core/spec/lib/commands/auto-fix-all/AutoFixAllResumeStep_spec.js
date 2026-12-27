import AutoFixAllResumeStep from '../../../../lib/commands/auto-fix-all/AutoFixAllResumeStep.js';
import Issue from '../../../../lib/services/Issue.js';
import { newIssueContext, rawIssue } from '../../../support/factories/issue.js';
import { captureRejection } from '../../../support/utils/captureRejection.js';

const USAGE = 'Usage: auto-fix-all-resume-step <repo_path> <id>';

describe('AutoFixAllResumeStep', () => {
  let stderr;
  let phase;
  let issueFactory;

  const newCommand = () => new AutoFixAllResumeStep(newIssueContext(), { issueFactory, stderr });

  beforeEach(() => {
    stderr = { write: jasmine.createSpy('write') };
    phase = jasmine.createSpy('phase');
    issueFactory = jasmine.createSpy('issueFactory').and.returnValue({ phase });
  });

  describe('for each row of the resume table', () => {
    [
      ['no stage', [], false, 'enhance'],
      ['Idea', ['Idea'], false, 'enhance'],
      ['Writting', ['Writting'], false, 'enhance'],
      ['Enhancing', ['Enhancing'], false, 'enhance'],
      ['Created', ['Created'], false, 'discuss'],
      ['Refined', ['Refined'], false, 'plan'],
      ['Ready', ['Ready'], false, 'implement'],
      ['an open PR', ['Ready'], true, 'monitor']
    ].forEach(([state, labels, openPr, step]) => {
      it(`starts at ${step} with ${state}`, async () => {
        const context = newIssueContext();
        const githubClient = { findOpenPr: async () => (openPr ? { number: 1 } : null) };
        const issueClient = { getIssue: async () => rawIssue(labels) };
        const command = new AutoFixAllResumeStep(context, {
          issueFactory: (id) => new Issue({ id, context, githubClient, issueClient }),
          stderr
        });

        expect(await command.run('12')).toBe(`START=${step}\n`);
        expect(stderr.write).not.toHaveBeenCalled();
      });
    });
  });

  it('asks for the phase of the given id', async () => {
    phase.and.resolveTo('plan');

    await newCommand().run('12');

    expect(issueFactory).toHaveBeenCalledOnceWith('12');
  });

  it('starts at enhance with a warning when the query fails', async () => {
    phase.and.rejectWith(new Error('Error: could not fetch issue #12 from o/r'));

    expect(await newCommand().run('12')).toBe('START=enhance\n');
    expect(stderr.write).toHaveBeenCalledOnceWith(
      'Warning: Error: could not fetch issue #12 from o/r; starting at enhance\n'
    );
  });

  it('starts at enhance with a warning on an unknown phase', async () => {
    phase.and.resolveTo('review');

    expect(await newCommand().run('12')).toBe('START=enhance\n');
    expect(stderr.write).toHaveBeenCalledOnceWith(
      'Warning: unknown phase \'review\' for #12; starting at enhance\n'
    );
  });

  it('builds the Issue entity from its context by default', async () => {
    const context = newIssueContext();

    context.resolveWithRef.and.rejectWith(new Error('Error: no origin'));

    expect(await new AutoFixAllResumeStep(context, { stderr }).run('12')).toBe('START=enhance\n');
    expect(context.resolveWithRef).toHaveBeenCalled();
  });

  [undefined, '', 'abc', '0', '012', '1.5'].forEach((id) => {
    it(`rejects with the usage message for the id ${JSON.stringify(id)}`, async () => {
      const error = await captureRejection(newCommand().run(id));

      expect(error.message).toBe(USAGE);
      expect(issueFactory).not.toHaveBeenCalled();
    });
  });
});
