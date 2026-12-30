import SpecDialogue from '../../../../../lib/commands/shared/SpecDialogue.js';
import FakeTty from '../../../../support/dummies/FakeTty.js';
import { ESC, OLD_HUB, specDialogueFixture } from '../../../../support/factories/specDialogueFixture.js';
import { PART_B, output } from '../../../../support/factories/specTopic.js';
import {
  fallbackOptions, registerNoTtyOptionParity, ttyChoices
} from '../../../../support/sharedExamples/noTtyOptionParity.js';

/** Any control character except the newline that ends a line. */
// eslint-disable-next-line no-control-regex
const CONTROL = /[\u0000-\u0009\u000b-\u001f\u007f-\u009f]/;

describe('SpecDialogue #run with the options of every case (acceptance 10)', () => {
  const fixture = specDialogueFixture();
  const { call, addSpec, addThenDeleteSpec, renameSpec } = fixture;

  /**
   * A scenario: the options the TTY rendered against the exit-4 ones.
   * @param {string} name - the scenario.
   * @param {Function} setup - prepares the repo and the body.
   * @param {...string} args - the arguments after the issue id.
   * @returns {object} the scenario.
   */
  const scenario = (name, setup, ...args) => {
    let preparedFor = null;

    /**
     * Prepare the repo once per example.
     * @returns {Promise<void>} resolves when ready.
     */
    const prepare = async () => {
      if (preparedFor !== fixture.repo) {
        preparedFor = fixture.repo;
        await setup();
      }
    };

    return {
      name,
      tty: async () => {
        await prepare();

        return ttyChoices((await call({ answers: ['abort'], args: ['7', ...args] })).tty.output);
      },
      fallback: async () => {
        await prepare();

        return fallbackOptions((await call({ available: false, args: ['7', ...args] })).stdout);
      }
    };
  };

  registerNoTtyOptionParity([
    scenario('missing, never generated', async () => {}, '--context', 'discuss'),
    scenario('missing, deleted', addThenDeleteSpec, '--context', 'plan'),
    scenario('missing, deleted, split', addThenDeleteSpec, '--context', 'split'),
    scenario('missing, renamed', async () => {
      await renameSpec();
      fixture.body = `**Spec hub:** [${OLD_HUB}](${OLD_HUB})`;
    }, '--context', 'discuss'),
    scenario('partial', async () => {
      await addSpec();
      await fixture.repo.git('rm', '--quiet', PART_B);
      await fixture.repo.commit('delete b');
    }, '--context', 'discuss'),
    scenario('invalid', async () => {
      fixture.body = '**Spec hub:** nothing\n';
    }, '--context', 'discuss'),
    scenario('invalid, split', async () => {
      fixture.body = '**Spec hub:** nothing\n';
    }, '--context', 'split'),
    scenario('anomaly', async () => {
      fixture.body = '## Context\n';
    }, '--context', 'split', '--implementation-split')
  ]);
});

describe('SpecDialogue #run dismissal', () => {
  const fixture = specDialogueFixture();
  const { discuss } = fixture;

  it('gives CHOICE=abort at EOF on the TTY', async () => {
    const { stdout, code } = await discuss([]);

    expect(stdout).toEqual(output('STATE=not_ready', 'REASON=missing', 'CHOICE=abort'));
    expect(code).toEqual(0);
  });

  it('gives CHOICE=abort when the TTY fails mid-prompt', async () => {
    const tty = new FakeTty();

    tty.ask = () => {
      throw new Error('EIO');
    };
    tty.write = () => {
      throw new Error('EIO');
    };

    const command = new SpecDialogue({ repoPath: fixture.repo.repoPath }, { issueClientFactory: fixture.issueClientFactory, push: fixture.push, tty, stderr: fixture.stderr });

    expect(await command.run('7', '--context', 'discuss'))
      .toEqual(output('STATE=not_ready', 'REASON=missing', 'CHOICE=abort'));
    expect(tty.closed).toBeTrue();
  });

  it('closes the TTY it opened', async () => {
    const { tty } = await discuss(['abort']);

    expect(tty.closed).toBeTrue();
  });
});

describe('SpecDialogue #run control characters', () => {
  const fixture = specDialogueFixture();
  const { discuss, noTty } = fixture;

  beforeEach(() => {
    fixture.body = `**Spec hub:** nothing${ESC}[2J\u0085\u009b and more\n`;
  });

  it('are stripped from the TTY', async () => {
    const { tty } = await discuss(['abort']);

    expect(tty.output).not.toMatch(CONTROL);
    expect(tty.output).toContain('nothing[2J');
  });

  it('are stripped from MESSAGE= and OPTION= lines', async () => {
    const { stdout } = await noTty('--context', 'discuss');

    expect(stdout).not.toMatch(CONTROL);
    expect(stdout).toContain('MESSAGE=');
  });
});
