import { mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import path from 'node:path';
import ArcanumSplitIssueSpecFlowPrompt, { FLOW_OPTIONS } from '../../../../lib/commands/arcanum-split-issue/ArcanumSplitIssueSpecFlowPrompt.js';
import SplitManifest from '../../../../lib/commands/arcanum-split-issue/SplitManifest.js';
import DispatchFailure from '../../../../lib/utils/errors/DispatchFailure.js';
import FakeTty from '../../../support/dummies/FakeTty.js';
import { splitIssueCommandFixture } from '../../../support/factories/splitIssueCommandFixture.js';
import {
  fallbackOptions, registerNoTtyOptionParity, ttyChoices
} from '../../../support/sharedExamples/noTtyOptionParity.js';
import { isolateGlobalConfig } from '../../../support/utils/isolatedGlobalConfig.js';

const ISSUE_ID = '999';

describe('ArcanumSplitIssueSpecFlowPrompt', () => {
  const fixture = splitIssueCommandFixture();
  const isolatedEnv = isolateGlobalConfig();
  let stderr;

  beforeEach(() => {
    stderr = jasmine.createSpyObj('stderr', ['write']);
  });

  afterEach(async () => {
    await rm(path.join(isolatedEnv().CLAUDE_CONFIG_DIR, 'arcanum-config.json'), { force: true });
  });

  /**
   * Writes a section of `arcanum-split-issue` config at one tier.
   * @param {('local'|'repo'|'global')} tier - the tier.
   * @param {object} section - the `arcanum-split-issue` section.
   * @returns {Promise<void>} resolves once written.
   */
  async function writeConfig(tier, section) {
    const env = isolatedEnv();
    const file = {
      local: path.join(fixture.repoPath, '.claude', 'state', 'arcanum-config.json'),
      repo: path.join(fixture.repoPath, '.claude', 'configuration', 'arcanum-repo-config.json'),
      global: path.join(env.CLAUDE_CONFIG_DIR, 'arcanum-config.json')
    }[tier];

    await mkdir(path.dirname(file), { recursive: true });
    await writeFile(file, JSON.stringify({ 'arcanum-split-issue': section }));
  }

  /**
   * Runs the command.
   * @param {object} [setup] - the run.
   * @param {string[]} [setup.answers] - the scripted TTY answers.
   * @param {boolean} [setup.available] - whether the TTY opens.
   * @param {string[]} [setup.args] - the flags after the repo path.
   * @returns {Promise<{stdout: string, code: number, tty: FakeTty}>} the result.
   */
  async function call({ answers = [], available = true, args = ['--issue', ISSUE_ID] } = {}) {
    const tty = new FakeTty({ available, answers });
    const command = new ArcanumSplitIssueSpecFlowPrompt(
      { repoPath: fixture.repoPath },
      { env: { ...isolatedEnv(), ARCANUM_TTY_DEVICE: '/dev/fake' }, stderr, ttyFactory: () => tty }
    );

    try {
      return { stdout: await command.run(...args), code: 0, tty };
    } catch (error) {
      if (error instanceof DispatchFailure) {
        return { stdout: error.stdout, code: error.exitCode, tty };
      }

      throw error;
    }
  }

  /**
   * @returns {Promise<(object|null)>} the recorded manifest.
   */
  async function manifest() {
    return new SplitManifest(fixture.repoPath, ISSUE_ID).read();
  }

  /**
   * @returns {string} everything written to stderr.
   */
  function stderrText() {
    return stderr.write.calls.allArgs().map(([text]) => text).join('');
  }

  describe('prompt mode', () => {
    it('prompts with none pre-selected when nothing is configured', async () => {
      const { stdout, code, tty } = await call({ answers: [''] });

      expect(tty.output).toContain('3) Flow C: no spec (today\'s split) (default)');
      expect(tty.questions[0]).toEqual('Choose an option [3]: ');
      expect(stdout).toEqual('FLOW=none\nSOURCE=prompt\n');
      expect(code).toEqual(0);
      expect((await manifest()).flow).toEqual('none');
    });

    it('lists the four options in order, with no issue-derived text', async () => {
      const { tty } = await call({ answers: ['3'] });

      expect(ttyChoices(tty.output)).toEqual(['specs-first', 'specs-inline', 'none', 'chat']);
      expect(tty.output).not.toContain(ISSUE_ID);
    });

    it('pre-selects the configured flow', async () => {
      await writeConfig('repo', { spec_flow: 'specs-inline' });

      const { stdout, tty } = await call({ answers: [''] });

      expect(tty.output).toContain('2) Flow B: specs and implementation issues now (default)');
      expect(stdout).toEqual('FLOW=specs-inline\nSOURCE=prompt\n');
    });

    [
      ['1', 'specs-first'],
      ['2', 'specs-inline'],
      ['3', 'none'],
      ['specs-first', 'specs-first'],
      ['Specs-Inline', 'specs-inline']
    ].forEach(([answer, flow]) => {
      it(`accepts '${answer}' as ${flow} and records it`, async () => {
        const { stdout, code } = await call({ answers: [answer] });

        expect(stdout).toEqual(`FLOW=${flow}\nSOURCE=prompt\n`);
        expect(code).toEqual(0);
        expect((await manifest()).flow).toEqual(flow);
      });
    });

    it('re-asks on an unknown answer', async () => {
      const { stdout, tty } = await call({ answers: ['9', 'nope', '1'] });

      expect(tty.questions.length).toEqual(3);
      expect(stdout).toEqual('FLOW=specs-first\nSOURCE=prompt\n');
    });

    it('exits 3 on Chat and records nothing', async () => {
      const { stdout, code } = await call({ answers: ['4'] });

      expect(stdout).toEqual('CHOICE=chat\n');
      expect(code).toEqual(3);
      expect(await manifest()).toBeNull();
    });

    it('closes the terminal', async () => {
      const { tty } = await call({ answers: ['1'] });

      expect(tty.closed).toBeTrue();
    });
  });

  describe('ask_spec_flow=false', () => {
    ['local', 'repo', 'global'].forEach((tier) => {
      it(`answers from spec_flow at the ${tier} tier without reading the terminal`, async () => {
        await writeConfig(tier, { spec_flow: 'specs-first', ask_spec_flow: false });

        const { stdout, code, tty } = await call();

        expect(stdout).toEqual(`FLOW=specs-first\nSOURCE=${tier}\n`);
        expect(code).toEqual(0);
        expect(tty.questions).toEqual([]);
        expect(tty.output).toEqual('');
        expect((await manifest()).flow).toEqual('specs-first');
      });
    });

    it('answers none with SOURCE=default when spec_flow is unset', async () => {
      await writeConfig('repo', { ask_spec_flow: false });

      const { stdout, code, tty } = await call();

      expect(stdout).toEqual('FLOW=none\nSOURCE=default\n');
      expect(code).toEqual(0);
      expect(tty.questions).toEqual([]);
      expect((await manifest()).flow).toEqual('none');
    });

    it('does not even open the terminal', async () => {
      await writeConfig('repo', { spec_flow: 'none', ask_spec_flow: false });

      const { code } = await call({ available: false });

      expect(code).toEqual(0);
    });
  });

  describe('invalid or non-boolean config', () => {
    it('warns, asks and pre-selects none on an invalid spec_flow, even with ask_spec_flow=false', async () => {
      await writeConfig('repo', { spec_flow: 'later', ask_spec_flow: false });

      const { stdout, tty } = await call({ answers: [''] });

      expect(stderrText()).toContain('unrecognized arcanum-split-issue.spec_flow value \'later\'');
      expect(tty.questions.length).toEqual(1);
      expect(tty.output).toContain('(default)');
      expect(stdout).toEqual('FLOW=none\nSOURCE=prompt\n');
    });

    it('exits 4 with DEFAULT=none on an invalid spec_flow and no terminal', async () => {
      await writeConfig('repo', { spec_flow: 'later', ask_spec_flow: false });

      const { stdout, code } = await call({ available: false });

      expect(code).toEqual(4);
      expect(stdout).toContain('DEFAULT=none\n');
    });

    it('warns and treats a non-boolean ask_spec_flow as true', async () => {
      await writeConfig('repo', { spec_flow: 'specs-first', ask_spec_flow: 'false' });

      const { stdout, tty } = await call({ answers: ['2'] });

      expect(stderrText()).toContain('unrecognized arcanum-split-issue.ask_spec_flow');
      expect(tty.questions.length).toEqual(1);
      expect(stdout).toEqual('FLOW=specs-inline\nSOURCE=prompt\n');
    });
  });

  describe('no terminal (exit 4)', () => {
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

  describe('dismissal', () => {
    it('exits 130 at EOF with nothing on stdout and nothing recorded', async () => {
      const { stdout, code } = await call({ answers: [] });

      expect(stdout).toEqual('');
      expect(code).toEqual(130);
      expect(await manifest()).toBeNull();
    });

    it('exits 130 when the terminal fails mid-prompt', async () => {
      const tty = new FakeTty();

      tty.ask = () => {
        throw new Error('EIO');
      };

      const command = new ArcanumSplitIssueSpecFlowPrompt(
        { repoPath: fixture.repoPath },
        { env: isolatedEnv(), stderr, ttyFactory: () => tty }
      );
      const error = await command.run('--issue', ISSUE_ID).catch((thrown) => thrown);

      expect(error.exitCode).toEqual(130);
      expect(error.stdout).toEqual('');
      expect(await manifest()).toBeNull();
    });

    it('leaves an existing manifest untouched', async () => {
      await new SplitManifest(fixture.repoPath, ISSUE_ID).setFlow('specs-first');

      await call({ answers: [] });

      expect((await manifest()).flow).toEqual('specs-first');
    });
  });

  describe('--recorded', () => {
    it('prints empty values when nothing is recorded', async () => {
      const { stdout, code, tty } = await call({ args: ['--issue', ISSUE_ID, '--recorded'] });

      expect(stdout).toEqual('FLOW=\nHUB=\n');
      expect(code).toEqual(0);
      expect(tty.questions).toEqual([]);
    });

    it('prints the recorded flow and hub, without reading config or the terminal', async () => {
      const recorded = new SplitManifest(fixture.repoPath, ISSUE_ID);

      await recorded.setFlow('specs-inline');
      await recorded.setHub('docs/agents/specs/my-topic/specs.md');
      await writeConfig('repo', { spec_flow: 'later' });

      const { stdout, tty } = await call({ args: ['--issue', ISSUE_ID, '--recorded'] });

      expect(stdout).toEqual('FLOW=specs-inline\nHUB=docs/agents/specs/my-topic/specs.md\n');
      expect(stderr.write).not.toHaveBeenCalled();
      expect(tty.output).toEqual('');
    });

    it('exits 1 on a malformed manifest', async () => {
      const file = new SplitManifest(fixture.repoPath, ISSUE_ID).file;

      await mkdir(path.dirname(file), { recursive: true });
      await writeFile(file, '{ nope');

      const { code } = await call({ args: ['--issue', ISSUE_ID, '--recorded'] });

      expect(code).toEqual(1);
      expect(stderrText()).toContain('malformed split manifest');
    });
  });

  describe('--set', () => {
    ['specs-first', 'specs-inline', 'none'].forEach((flow) => {
      it(`records ${flow}`, async () => {
        const { stdout, code } = await call({ args: ['--issue', ISSUE_ID, '--set', flow] });

        expect(stdout).toEqual(`FLOW=${flow}\n`);
        expect(code).toEqual(0);
        expect(JSON.parse(await readFile(new SplitManifest(fixture.repoPath, ISSUE_ID).file, 'utf8')).flow)
          .toEqual(flow);
      });
    });

    it('exits 2 on an invalid flow, with the reason on stderr and nothing recorded', async () => {
      const { stdout, code } = await call({ args: ['--issue', ISSUE_ID, '--set', 'chat'] });

      expect(stdout).toEqual('');
      expect(code).toEqual(2);
      expect(stderrText()).toContain('invalid flow \'chat\'');
      expect(await manifest()).toBeNull();
    });
  });

  describe('usage errors', () => {
    [
      ['no arguments', []],
      ['a non-numeric id', ['--issue', 'abc']],
      ['a missing id', ['--issue']],
      ['a missing --set value', ['--issue', ISSUE_ID, '--set']],
      ['an unknown flag', ['--issue', ISSUE_ID, '--bogus']],
      ['--recorded with --set', ['--issue', ISSUE_ID, '--recorded', '--set', 'none']]
    ].forEach(([name, args]) => {
      it(`exits 1 on ${name}`, async () => {
        const { stdout, code } = await call({ args });

        expect(stdout).toEqual('');
        expect(code).toEqual(1);
        expect(stderrText()).toContain('Usage: spec_flow_prompt.sh');
      });
    });
  });
});
