import { FLOW_OPTIONS } from '../../../../../lib/commands/arcanum-split-issue/ArcanumSplitIssueSpecFlowPrompt.js';
import {
  fallbackOptions, registerNoTtyOptionParity, ttyChoices
} from '../../../../support/sharedExamples/noTtyOptionParity.js';
import {
  splitIssueSpecFlowPromptSetup
} from '../../../../support/factories/splitIssueSpecFlowPromptSetup.js';

describe('ArcanumSplitIssueSpecFlowPrompt no terminal (exit 4)', () => {
  const fixture = splitIssueSpecFlowPromptSetup();
  const { writeConfig, call, manifest } = fixture;

  it('reports the fallback with the default and every option id', async () => {
    const { stdout, code } = await call({ available: false });

    expect(code).toEqual(4);
    expect(stdout).toEqual(
      'FALLBACK=chat\nDEFAULT=none\nOPTION=specs-first\nOPTION=specs-inline\nOPTION=none\nOPTION=chat\n'
    );
  });

  it('reports the configured default', async () => {
    await writeConfig('repo', { spec_flow: 'specs-first' });

    const { stdout } = await call({ available: false });

    expect(stdout).toContain('DEFAULT=specs-first\n');
  });

  it('records nothing', async () => {
    await call({ available: false });

    expect(await manifest()).toBeNull();
  });

  it('is built from the same table as the menu', () => {
    expect(FLOW_OPTIONS.map(({ id }) => id)).toEqual(['specs-first', 'specs-inline', 'none', 'chat']);
  });

  registerNoTtyOptionParity([
    {
      name: 'no config',
      tty: async () => ttyChoices((await call({ answers: ['3'] })).tty.output),
      fallback: async () => fallbackOptions((await call({ available: false })).stdout)
    },
    {
      name: 'invalid spec_flow',
      tty: async () => {
        await writeConfig('repo', { spec_flow: 'later' });

        return ttyChoices((await call({ answers: ['3'] })).tty.output);
      },
      fallback: async () => fallbackOptions((await call({ available: false })).stdout)
    }
  ]);
});
