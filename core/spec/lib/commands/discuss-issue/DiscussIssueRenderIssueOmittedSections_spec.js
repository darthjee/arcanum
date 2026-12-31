import { discussIssueRenderIssueFixture } from '../../../support/factories/discussIssueRenderIssueFixture.js';

describe('DiscussIssueRenderIssue (omitted sections)', () => {
  const world = discussIssueRenderIssueFixture();

  describe('#run', () => {
    it('collapses the blank lines left behind by an omitted description section', async () => {
      const content = await world.render(
        'Something broke',
        '',
        '## Problem\nProb text',
        '## Expected Behavior\nExp text',
        '## Solution\nSol text',
        '## Benefits\nBen text'
      );

      expect(content).toEqual(
        [
          '# Issue: Something broke',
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

    it('collapses the blank lines left behind by an omitted problem section', async () => {
      const content = await world.render(
        'Something broke',
        '## Description\nDesc text',
        '',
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

    it('collapses the blank lines left behind by an omitted expected_behavior section', async () => {
      const content = await world.render(
        'Something broke',
        '## Description\nDesc text',
        '## Problem\nProb text',
        '',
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
          '## Solution',
          'Sol text',
          '',
          '## Benefits',
          'Ben text',
          ''
        ].join('\n')
      );
    });

    it('collapses the blank lines left behind by an omitted solution section', async () => {
      const content = await world.render(
        'Something broke',
        '## Description\nDesc text',
        '## Problem\nProb text',
        '## Expected Behavior\nExp text',
        '',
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
          '## Benefits',
          'Ben text',
          ''
        ].join('\n')
      );
    });

    it('trims a trailing blank line left behind by an omitted benefits section', async () => {
      const content = await world.render(
        'Something broke',
        '## Description\nDesc text',
        '## Problem\nProb text',
        '## Expected Behavior\nExp text',
        '## Solution\nSol text',
        ''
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
          ''
        ].join('\n')
      );
    });

    it('collapses a longer blank-line run left behind by multiple consecutive omissions', async () => {
      const content = await world.render(
        'Something broke',
        '## Description\nDesc text',
        '',
        '',
        '',
        '## Benefits\nBen text'
      );

      expect(content).toEqual(
        ['# Issue: Something broke', '', '## Description', 'Desc text', '', '## Benefits', 'Ben text', ''].join('\n')
      );
    });
  });
});
