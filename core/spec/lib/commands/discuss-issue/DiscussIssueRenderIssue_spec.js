import { HOSTILE_VALUE } from '../../../support/fixtures/hostileTemplateValue.js';
import { discussIssueRenderIssueFixture } from '../../../support/factories/discussIssueRenderIssueFixture.js';

describe('DiscussIssueRenderIssue', () => {
  const world = discussIssueRenderIssueFixture();

  describe('#run', () => {
    it('renders every section when all arguments are present', async () => {
      const content = await world.render(
        'Something broke',
        '## Description\nDesc text',
        '## Problem\nProb text',
        '## Expected Behavior\nExp text',
        '## Solution\nSol text',
        '## Benefits\nBen text'
      );

      expect(content).toEqual(
        [
          '# Issue: Something broke',
          '',
          '## Description',
          'Desc text',
          '',
          '## Problem',
          'Prob text',
          '',
          '## Expected Behavior',
          'Exp text',
          '',
          '## Solution',
          'Sol text',
          '',
          '## Benefits',
          'Ben text',
          ''
        ].join('\n')
      );
    });

    it('inserts hostile values verbatim in a single pass, keeping stray placeholders literal', async () => {
      const content = await world.render(
        HOSTILE_VALUE,
        `## Description\n${HOSTILE_VALUE}`,
        `## Problem\n${HOSTILE_VALUE}`,
        `## Expected Behavior\n${HOSTILE_VALUE}`,
        `## Solution\n${HOSTILE_VALUE}`,
        `## Benefits\n${HOSTILE_VALUE}`
      );

      expect(content).toEqual(
        [
          '# Issue: a $& b $` c $\' d $$ e $1 f & g \\ h \\\\ i %%SOLUTION%% j %%BODY%%',
          '',
          '## Description',
          HOSTILE_VALUE,
          '',
          '## Problem',
          HOSTILE_VALUE,
          '',
          '## Expected Behavior',
          HOSTILE_VALUE,
          '',
          '## Solution',
          HOSTILE_VALUE,
          '',
          '## Benefits',
          HOSTILE_VALUE,
          ''
        ].join('\n')
      );
    });

    it('still collapses blank-line runs around omitted sections when values are hostile', async () => {
      const content = await world.render(HOSTILE_VALUE, '', '', '', `## Solution\n${HOSTILE_VALUE}`, '');

      expect(content).toEqual(`# Issue: ${HOSTILE_VALUE}\n\n## Solution\n${HOSTILE_VALUE}\n`);
    });

    it('throws and writes no file when outputFile is missing', async () => {
      await expectAsync(
        world.newCommand().run('', 'Something broke', '## Description\nDesc text')
      ).toBeRejectedWithError();

      expect(await world.outputExists()).toBeFalse();
    });

    it('throws and writes no file when title is missing', async () => {
      await expectAsync(
        world.newCommand().run(world.outputFile, '', '## Description\nDesc text')
      ).toBeRejectedWithError();

      expect(await world.outputExists()).toBeFalse();
    });
  });
});
