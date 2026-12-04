import { readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import SpecDialogue from '../../../../lib/commands/shared/SpecDialogue.js';
import GithubIssueService from '../../../../lib/services/GithubIssueService.js';
import GuardedIssueBodyPush from '../../../../lib/services/GuardedIssueBodyPush.js';
import DispatchFailure from '../../../../lib/utils/errors/DispatchFailure.js';
import FakeTty from '../../../support/dummies/FakeTty.js';
import {
  fallbackOptions, registerNoTtyOptionParity, ttyChoices
} from '../../../support/sharedExamples/noTtyOptionParity.js';
import { createSpecRepo } from '../../../support/utils/specRepo.js';

const TOPIC = 'docs/agents/specs/my-topic';
const HUB = `${TOPIC}/specs.md`;
const PART_A = `${TOPIC}/a.md`;
const PART_B = `${TOPIC}/b.md`;
const HUB_CONTENT = '# Spec\n\n## Parts\n\n- [a](a.md)\n- [b](b.md)\n';
const POINTER = `**Spec hub:** [${HUB}](${HUB})`;
const OLD_HUB = 'docs/agents/specs/old-topic.md';
const NEW_HUB = 'docs/agents/specs/new-topic.md';
const SINGLE_CONTENT = '# Old topic\n\nA spec that is long enough for git to see the rename.\n\nSecond paragraph.\n';
const OTHER_HUB = 'docs/agents/specs/other-topic/specs.md';
const OTHER_POINTER = `**Spec hub:** [${OTHER_HUB}](${OTHER_HUB})`;
const ESC = String.fromCharCode(27);

/** Any control character except the newline that ends a line. */
// eslint-disable-next-line no-control-regex
const CONTROL = /[\u0000-\u0009\u000b-\u001f\u007f-\u009f]/;

/**
 * Join output lines, each newline-terminated.
 * @param {...string} lines - the lines.
 * @returns {string} the output.
 */
const output = (...lines) => lines.map((line) => `${line}\n`).join('');

/**
 * The lines of a stdout, without the trailing newline.
 * @param {string} stdout - the stdout.
 * @returns {string[]} the lines.
 */
const linesOf = (stdout) => stdout.split('\n').filter(Boolean);

describe('SpecDialogue', () => {
  let repo;
  let body;
  let bodyReads;
  let getIssue;
  let updateIssue;
  let githubIssueService;
  let push;
  let resolver;
  let stderr;

  /**
   * Run the command with a scripted terminal.
   * @param {object} setup - the run.
   * @param {string[]} [setup.answers] - the TTY answers.
   * @param {boolean} [setup.available] - whether the TTY opens.
   * @param {string[]} setup.args - the arguments after the repo path.
   * @returns {Promise<{stdout: string, code: number, tty: FakeTty}>} the outcome.
   */
  const call = async ({ answers = [], available = true, args }) => {
    const tty = new FakeTty({ answers, available });
    const command = new SpecDialogue(
      { repoPath: repo.repoPath },
      { githubIssueService, push, tty, stderr, ...(resolver ? { resolver } : {}) }
    );

    try {
      return { stdout: await command.run(...args), code: 0, tty };
    } catch (error) {
      if (error instanceof DispatchFailure) {
        return { stdout: error.stdout, code: error.exitCode, tty };
      }

      throw error;
    }
  };

  /**
   * Run `spec-dialogue 7 --context discuss ...` with answers on the TTY.
   * @param {string[]} answers - the TTY answers.
   * @param {...string} extra - extra flags.
   * @returns {Promise<object>} the outcome.
   */
  const discuss = (answers, ...extra) => call({ answers, args: ['7', '--context', 'discuss', ...extra] });

  /**
   * Run without a TTY.
   * @param {...string} args - the arguments after the issue id.
   * @returns {Promise<object>} the outcome.
   */
  const noTty = (...args) => call({ available: false, args: ['7', ...args] });

  /**
   * Commit with a fixed committer date, so "latest" is unambiguous.
   * @param {string} message - the message.
   * @param {string} time - the ISO date.
   * @returns {Promise<string>} the commit sha.
   */
  const commitAt = async (message, time) => {
    process.env.GIT_COMMITTER_DATE = time;

    try {
      return await repo.commit(message);
    } finally {
      delete process.env.GIT_COMMITTER_DATE;
    }
  };

  const addSpec = async () => {
    await repo.write(HUB, HUB_CONTENT);
    await repo.write(PART_A);
    await repo.write(PART_B);

    return repo.commit('add spec');
  };

  /**
   * Add the spec, then delete it all in a later commit.
   * @returns {Promise<string>} the deletion commit.
   */
  const addThenDeleteSpec = async () => {
    await addSpec();
    await repo.git('rm', '-r', '--quiet', TOPIC);

    return repo.commit('delete spec');
  };

  /**
   * Add a single-file spec and rename it.
   * @returns {Promise<string>} the rename commit.
   */
  const renameSpec = async () => {
    await repo.write(OLD_HUB, SINGLE_CONTENT);
    await repo.commit('add old topic');
    await repo.git('mv', OLD_HUB, NEW_HUB);

    return repo.commit('rename topic');
  };

  beforeEach(async () => {
    repo = await createSpecRepo();
    body = POINTER;
    bodyReads = 0;
    resolver = null;
    getIssue = jasmine.createSpy('getIssue').and.callFake(async () => {
      bodyReads += 1;

      return { body };
    });
    updateIssue = jasmine.createSpy('updateIssue').and.callFake(async (id, payload) => {
      body = payload.body;
    });
    githubIssueService = new GithubIssueService();
    spyOn(githubIssueService, 'issueClient').and.returnValue({ getIssue, updateIssue });
    push = new GuardedIssueBodyPush({
      origin: { resolve: async () => ({ repo: 'darthjee/arcanum' }) },
      githubIssueService
    });
    stderr = { write: jasmine.createSpy('stderr.write') };
  });

  afterEach(async () => {
    await repo.cleanup();
  });

  describe('#run', () => {
    describe('when nothing needs deciding', () => {
      it('prints STATE=none for a body without a pointer, without opening the TTY', async () => {
        body = '## Context\n';

        const { stdout, code, tty } = await discuss([]);

        expect(stdout).toEqual(output('STATE=none'));
        expect(code).toEqual(0);
        expect(tty.questions).toEqual([]);
        expect(tty.output).toEqual('');
      });

      it('prints the hub and the parts in order when ready', async () => {
        await addSpec();

        const { stdout, code, tty } = await discuss([]);

        expect(stdout).toEqual(output('STATE=ready', `HUB=${HUB}`, `PART=${PART_A}`, `PART=${PART_B}`));
        expect(code).toEqual(0);
        expect(tty.questions).toEqual([]);
      });

      it('fetches the live body of the issue from the target repo', async () => {
        await discuss([]);

        expect(githubIssueService.issueClient).toHaveBeenCalledWith(repo.repoPath);
        expect(getIssue).toHaveBeenCalledWith('7');
      });

      it('prints STATE=none for a pointer-less issue in the split context without the flag', async () => {
        body = '## Context\n';

        const { stdout, tty } = await call({ args: ['7', '--context', 'split'] });

        expect(stdout).toEqual(output('STATE=none'));
        expect(tty.questions).toEqual([]);
      });
    });

    describe('when the spec was deleted (acceptance 5)', () => {
      let deletion;

      beforeEach(async () => {
        deletion = await addThenDeleteSpec();
      });

      it('offers Restore with the deletion commit', async () => {
        const { tty } = await discuss(['abort']);

        expect(tty.output).toContain(`the issue declares a spec at \`${HUB}\` and it was deleted in \`${deletion.slice(0, 7)}\``);
        expect(tty.output).toContain(`Restore from \`${deletion.slice(0, 7)}\``);
        expect(ttyChoices(tty.output)).toEqual(['write', 'restore', 'proceed', 'abort', 'chat']);
      });

      it('restores only the absent files, reports them, and re-resolves to ready', async () => {
        const { stdout, code } = await discuss(['restore']);

        expect(code).toEqual(0);
        expect(stdout).toEqual(output(
          'STATE=not_ready', 'REASON=missing', 'CHOICE=restore', `COMMIT=${deletion}`,
          `RESTORED=${PART_A}`, `RESTORED=${PART_B}`, `RESTORED=${HUB}`,
          'STATE=ready', `HUB=${HUB}`, `PART=${PART_A}`, `PART=${PART_B}`
        ));
        expect(await readFile(path.join(repo.repoPath, HUB), 'utf8')).toEqual(HUB_CONTENT);
      });

      it('never overwrites a target path that already exists', async () => {
        await repo.write(PART_A, 'local edit\n');

        const { stdout } = await discuss(['restore']);

        expect(linesOf(stdout)).toContain(`RESTORED=${HUB}`);
        expect(linesOf(stdout)).toContain(`RESTORED=${PART_B}`);
        expect(linesOf(stdout)).not.toContain(`RESTORED=${PART_A}`);
        expect(await readFile(path.join(repo.repoPath, PART_A), 'utf8')).toEqual('local edit\n');
      });

      it('offers Write with the hub path', async () => {
        const { stdout } = await discuss(['write']);

        expect(stdout).toEqual(output('STATE=not_ready', 'REASON=missing', 'CHOICE=write', `PATH=${HUB}`));
      });

      it('does not touch the issue for proceed or abort', async () => {
        const proceed = await discuss(['proceed']);
        const abort = await discuss(['abort']);

        expect(proceed.stdout).toEqual(output('STATE=not_ready', 'REASON=missing', 'CHOICE=proceed'));
        expect(abort.stdout).toEqual(output('STATE=not_ready', 'REASON=missing', 'CHOICE=abort'));
        expect(updateIssue).not.toHaveBeenCalled();
      });

      it('accepts a menu number and a name, and re-asks on anything else', async () => {
        const { stdout, tty } = await discuss(['9', 'nonsense', '4']);

        expect(stdout).toEqual(output('STATE=not_ready', 'REASON=missing', 'CHOICE=abort'));
        expect(tty.questions.length).toEqual(3);
      });

      it('a chat answer exits 3 with only the choice', async () => {
        const { stdout, code } = await discuss(['chat']);

        expect(stdout).toEqual(output('CHOICE=chat'));
        expect(code).toEqual(3);
      });

      it('re-invoked with --restore, restores without prompting', async () => {
        const { stdout, tty } = await call({ args: ['7', '--context', 'discuss', '--restore', deletion] });

        expect(stdout).toContain('CHOICE=restore\n');
        expect(stdout).toContain('STATE=ready\n');
        expect(tty.questions).toEqual([]);
      });
    });

    describe('when the spec is partial', () => {
      let first;
      let second;

      beforeEach(async () => {
        await addSpec();
        await repo.git('rm', '--quiet', PART_A);
        first = await commitAt('delete a', '2024-01-01T00:00:00Z');
        await repo.git('rm', '--quiet', PART_B);
        second = await commitAt('delete b', '2024-01-02T00:00:00Z');
      });

      it('offers the latest deletion commit', async () => {
        const { stdout } = await noTty('--context', 'discuss');

        expect(linesOf(stdout)).toContain(`COMMIT=${second}`);
        expect(stdout).not.toContain(first);
      });

      it('prompts again for the part still missing', async () => {
        const { stdout } = await discuss(['restore', 'abort']);

        expect(stdout).toEqual(output(
          'STATE=not_ready', 'REASON=partial', 'CHOICE=restore', `COMMIT=${second}`, `RESTORED=${PART_B}`,
          'STATE=not_ready', 'REASON=partial', 'CHOICE=abort'
        ));
      });

      it('offers the earlier commit on the second prompt', async () => {
        const { stdout } = await discuss(['restore', 'restore']);

        expect(linesOf(stdout)).toContain(`COMMIT=${first}`);
        expect(linesOf(stdout)).toContain(`RESTORED=${PART_A}`);
        expect(stdout.endsWith(output('STATE=ready', `HUB=${HUB}`, `PART=${PART_A}`, `PART=${PART_B}`))).toBeTrue();
      });
    });

    describe('when the topic was renamed', () => {
      let rename;

      beforeEach(async () => {
        rename = await renameSpec();
        body = `**Spec hub:** [${OLD_HUB}](${OLD_HUB})`;
      });

      it('offers Repoint and not Restore', async () => {
        const { tty } = await discuss(['abort']);

        expect(tty.output).toContain(`Update the pointer to \`${NEW_HUB}\``);
        expect(ttyChoices(tty.output)).toEqual(['write', 'repoint', 'proceed', 'abort', 'chat']);
      });

      it('pushes the new pointer with allowChange and re-resolves', async () => {
        spyOn(push, 'pushPointer').and.callThrough();

        const { stdout } = await discuss(['repoint']);

        expect(push.pushPointer).toHaveBeenCalledWith(repo.repoPath, '7', NEW_HUB, { allowChange: true });
        expect(body).toEqual(`**Spec hub:** [${NEW_HUB}](${NEW_HUB})`);
        expect(stdout).toEqual(output(
          'STATE=not_ready', 'REASON=missing', 'CHOICE=repoint', `PATH=${NEW_HUB}`,
          'STATE=ready', `HUB=${NEW_HUB}`
        ));
      });

      it('re-invoked with --repoint, takes the target from the evidence', async () => {
        const { stdout, tty } = await call({ args: ['7', '--context', 'discuss', '--repoint'] });

        expect(stdout).toContain(`PATH=${NEW_HUB}\n`);
        expect(tty.questions).toEqual([]);
      });

      it('rejects --restore, since a rename is not a deletion', async () => {
        const { stdout, code } = await noTty('--context', 'discuss', '--restore', rename);

        expect(code).toEqual(2);
        expect(stdout).toMatch(/^REJECTED=/);
        expect(updateIssue).not.toHaveBeenCalled();
      });

      it('prompts again when the rename target is itself not ready', async () => {
        await repo.git('rm', '--quiet', NEW_HUB);

        await repo.commit('delete new topic');
        const { stdout } = await discuss(['repoint', 'abort']);

        expect(stdout).toEqual(output(
          'STATE=not_ready', 'REASON=missing', 'CHOICE=repoint', `PATH=${NEW_HUB}`,
          'STATE=not_ready', 'REASON=missing', 'CHOICE=abort'
        ));
      });
    });

    describe('when the pointer is invalid', () => {
      beforeEach(() => {
        body = '# Title\n\n**Spec hub:** nothing useful\n\n## Context\n';
      });

      it('offers Fix and not Write', async () => {
        const { tty } = await discuss(['abort']);

        expect(ttyChoices(tty.output)).toEqual(['fix', 'proceed', 'abort', 'chat']);
        expect(tty.output).toContain('the issue declares a spec at `nothing useful` and it is invalid: the pointer is not a single Markdown link');
      });

      it('re-asks a rejected path without a cap, and writes none of them', async () => {
        await addSpec();

        const rejected = ['nope', '../x', 'docs/agents/specs/UP.md', ''].concat(Array.from({ length: 10 }, (_, i) => `bad-${i}`));
        const { stdout, tty } = await discuss(['fix', ...rejected, HUB]);

        expect(stdout.startsWith(output('STATE=not_ready', 'REASON=invalid', 'CHOICE=fix', `PATH=${HUB}`))).toBeTrue();
        expect(tty.output.match(/Rejected:/g).length).toEqual(rejected.length);
        expect(updateIssue).toHaveBeenCalledTimes(1);
      });

      it('pushes a valid path with allowChange and re-resolves', async () => {
        await addSpec();
        spyOn(push, 'pushPointer').and.callThrough();

        const { stdout } = await discuss(['fix', HUB]);

        expect(push.pushPointer).toHaveBeenCalledWith(repo.repoPath, '7', HUB, { allowChange: true });
        expect(body).toEqual(`# Title\n\n${POINTER}\n\n## Context\n`);
        expect(stdout).toEqual(output(
          'STATE=not_ready', 'REASON=invalid', 'CHOICE=fix', `PATH=${HUB}`,
          'STATE=ready', `HUB=${HUB}`, `PART=${PART_A}`, `PART=${PART_B}`
        ));
      });

      it('offers Write once the fixed path is valid but absent', async () => {
        const { stdout } = await discuss(['fix', HUB, 'write']);

        expect(stdout).toEqual(output(
          'STATE=not_ready', 'REASON=invalid', 'CHOICE=fix', `PATH=${HUB}`,
          'STATE=not_ready', 'REASON=missing', 'CHOICE=write', `PATH=${HUB}`
        ));
      });

      it('gives CHOICE=abort when the TTY closes while the path is asked', async () => {
        const { stdout, code } = await discuss(['fix']);

        expect(stdout).toEqual(output('STATE=not_ready', 'REASON=invalid', 'CHOICE=abort'));
        expect(code).toEqual(0);
        expect(updateIssue).not.toHaveBeenCalled();
      });
    });

    describe('re-invocation flags', () => {
      it('--fix-path with a good path pushes and resolves', async () => {
        body = '**Spec hub:** nothing\n';
        await addSpec();

        const { stdout, tty } = await call({ args: ['7', '--context', 'plan', '--fix-path', HUB] });

        expect(stdout.startsWith(output('STATE=not_ready', 'REASON=invalid', 'CHOICE=fix', `PATH=${HUB}`))).toBeTrue();
        expect(tty.questions).toEqual([]);
      });

      it('--fix-path with a bad path exits 2 and pushes nothing', async () => {
        body = '**Spec hub:** nothing\n';

        const { stdout, code } = await noTty('--context', 'plan', '--fix-path', 'docs/other.md');

        expect(code).toEqual(2);
        expect(stdout).toMatch(/^REJECTED=.*docs\/other\.md/);
        expect(updateIssue).not.toHaveBeenCalled();
      });

      it('--fix-path outside the invalid reason exits 2', async () => {
        const { stdout, code } = await noTty('--context', 'plan', '--fix-path', HUB);

        expect(code).toEqual(2);
        expect(stdout).toMatch(/^REJECTED=/);
      });

      it('--restore with a sha not in the evidence exits 2', async () => {
        await addThenDeleteSpec();

        const { stdout, code } = await noTty('--context', 'discuss', '--restore', 'a'.repeat(40));

        expect(code).toEqual(2);
        expect(stdout).toMatch(/^REJECTED=/);
      });

      it('--repoint without renamed_to exits 2', async () => {
        await addThenDeleteSpec();

        const { stdout, code } = await noTty('--context', 'discuss', '--repoint');

        expect(code).toEqual(2);
        expect(stdout).toMatch(/^REJECTED=/);
      });

      it('--add-pointer-path outside the anomaly exits 2', async () => {
        const { stdout, code } = await noTty('--context', 'split', '--add-pointer-path', HUB);

        expect(code).toEqual(2);
        expect(stdout).toMatch(/^REJECTED=/);
      });

      it('an action flag on a ready spec exits 2', async () => {
        await addSpec();

        const { code } = await noTty('--context', 'discuss', '--repoint');

        expect(code).toEqual(2);
      });

      it('prints a rejected path without its control characters', async () => {
        body = '**Spec hub:** nothing\n';

        const { stdout } = await noTty('--context', 'plan', '--fix-path', `x${ESC}[31mred`);

        expect(stdout).not.toContain(ESC);
        expect(stdout).toContain('x[31mred');
      });

      it('exits 4 after a restore that leaves the spec not ready, keeping RESTORED', async () => {
        const deletion = await addThenDeleteSpec();

        await repo.write(HUB, '# Spec\n\n## Parts\n\n- [a](a.md)\n- [c](c.md)\n');
        await repo.git('add', '--all');

        const { stdout, code } = await noTty('--context', 'discuss', '--restore', deletion);

        expect(code).toEqual(4);
        expect(stdout.startsWith('FALLBACK=chat\n')).toBeTrue();
        expect(linesOf(stdout)).toContain(`RESTORED=${PART_A}`);
      });
    });

    describe('in the split context', () => {
      beforeEach(async () => {
        await addThenDeleteSpec();
      });

      it('labels proceed as a normal split and returns normal_split', async () => {
        const { stdout, tty } = await call({ answers: ['normal_split'], args: ['7', '--context', 'split'] });

        expect(stdout).toEqual(output('STATE=not_ready', 'REASON=missing', 'CHOICE=normal_split'));
        expect(ttyChoices(tty.output)).toEqual(['write', 'restore', 'normal_split', 'abort', 'chat']);
        expect(tty.output).toContain('Run a normal split instead');
      });

      it('shows the anomaly menu with the flag and no pointer', async () => {
        body = '## Context\n';

        const { stdout, tty } = await call({
          answers: ['abort'], args: ['7', '--context', 'split', '--implementation-split']
        });

        expect(stdout).toEqual(output('STATE=none', 'CHOICE=abort'));
        expect(ttyChoices(tty.output)).toEqual(['add_pointer', 'normal_split', 'abort', 'chat']);
      });

      it('adds the pointer without allowChange, then re-resolves', async () => {
        body = '# Title\n\n## Context\n';
        await repo.write(HUB, HUB_CONTENT);
        await repo.write(PART_A);
        await repo.write(PART_B);
        spyOn(push, 'pushPointer').and.callThrough();

        const { stdout } = await call({
          answers: ['add_pointer', HUB], args: ['7', '--context', 'split', '--implementation-split']
        });

        expect(push.pushPointer).toHaveBeenCalledWith(repo.repoPath, '7', HUB, { allowChange: false });
        expect(body).toEqual(`# Title\n\n${POINTER}\n\n## Context\n`);
        expect(stdout).toEqual(output(
          'STATE=none', 'CHOICE=add_pointer', `PATH=${HUB}`,
          'STATE=ready', `HUB=${HUB}`, `PART=${PART_A}`, `PART=${PART_B}`
        ));
      });

      it('--add-pointer-path pushes without prompting, and rejects a bad path with exit 2', async () => {
        body = '## Context\n';

        const bad = await noTty('--context', 'split', '--implementation-split', '--add-pointer-path', 'nope');
        const good = await noTty('--context', 'split', '--implementation-split', '--add-pointer-path', HUB);

        expect(bad.code).toEqual(2);
        expect(good.code).toEqual(4);
        expect(good.stdout.startsWith('FALLBACK=chat\nSTATE=not_ready\nREASON=missing\n')).toBeTrue();
        expect(updateIssue).toHaveBeenCalledTimes(1);
        expect(body).toContain(POINTER);
      });

      it('rejects --implementation-split outside the split context', async () => {
        const { code } = await noTty('--context', 'plan', '--implementation-split');

        expect(code).toEqual(1);
      });
    });

    describe('without a TTY', () => {
      it('exits 4 with the message, the commit and the options', async () => {
        const deletion = await addThenDeleteSpec();
        const { stdout, code, tty } = await noTty('--context', 'discuss');

        expect(code).toEqual(4);
        expect(tty.questions).toEqual([]);
        expect(stdout).toEqual(output(
          'FALLBACK=chat', 'STATE=not_ready', 'REASON=missing',
          `MESSAGE=the issue declares a spec at \`${HUB}\` and it was deleted in \`${deletion.slice(0, 7)}\``,
          `COMMIT=${deletion}`,
          'OPTION=write', 'OPTION=restore', 'OPTION=proceed', 'OPTION=abort', 'OPTION=chat'
        ));
      });

      it('reports the rename target as PATH and the fold footer as a message line', async () => {
        await renameSpec();
        body = `**Spec hub:** [${OLD_HUB}](${OLD_HUB})`;

        const { stdout } = await noTty('--context', 'discuss');

        expect(linesOf(stdout)).toContain(`PATH=${NEW_HUB}`);
        expect(linesOf(stdout)).not.toContain('OPTION=restore');
      });

      it('adds the fold provenance footer as its own MESSAGE line', async () => {
        await repo.write('docs/agents/folded.md', `> Folded from spec \`${HUB}\` by #12.\n`);
        await repo.commit('fold');

        const { stdout } = await noTty('--context', 'discuss');

        expect(linesOf(stdout)).toContain(`MESSAGE=> Folded from spec \`${HUB}\` by #12.`);
        expect(linesOf(stdout).filter((line) => line.startsWith('MESSAGE=')).length).toEqual(2);
      });

      it('reports the anomaly menu', async () => {
        body = '## Context\n';

        const { stdout, code } = await noTty('--context', 'split', '--implementation-split');

        expect(code).toEqual(4);
        expect(stdout).toMatch(/^FALLBACK=chat\nSTATE=none\nMESSAGE=/);
        expect(fallbackOptions(stdout)).toEqual(['add_pointer', 'normal_split', 'abort', 'chat']);
      });
    });

    describe('with the options of every case (acceptance 10)', () => {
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
          if (preparedFor !== repo) {
            preparedFor = repo;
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
          body = `**Spec hub:** [${OLD_HUB}](${OLD_HUB})`;
        }, '--context', 'discuss'),
        scenario('partial', async () => {
          await addSpec();
          await repo.git('rm', '--quiet', PART_B);
          await repo.commit('delete b');
        }, '--context', 'discuss'),
        scenario('invalid', async () => {
          body = '**Spec hub:** nothing\n';
        }, '--context', 'discuss'),
        scenario('invalid, split', async () => {
          body = '**Spec hub:** nothing\n';
        }, '--context', 'split'),
        scenario('anomaly', async () => {
          body = '## Context\n';
        }, '--context', 'split', '--implementation-split')
      ]);
    });

    describe('dismissal', () => {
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

        const command = new SpecDialogue({ repoPath: repo.repoPath }, { githubIssueService, push, tty, stderr });

        expect(await command.run('7', '--context', 'discuss'))
          .toEqual(output('STATE=not_ready', 'REASON=missing', 'CHOICE=abort'));
        expect(tty.closed).toBeTrue();
      });

      it('closes the TTY it opened', async () => {
        const { tty } = await discuss(['abort']);

        expect(tty.closed).toBeTrue();
      });
    });

    describe('control characters', () => {
      beforeEach(() => {
        body = `**Spec hub:** nothing${ESC}[2J\u0085\u009b and more\n`;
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

    describe('when a push fails', () => {
      beforeEach(() => {
        body = '**Spec hub:** nothing\n';
        resolver = jasmine.createSpyObj('resolver', ['explain']);
        resolver.explain.and.callFake(async () => ({
          result: {
            state: 'not_ready', reason: 'invalid', hub: null, parts: [], missing_parts: [],
            source_line: '**Spec hub:** nothing', warnings: [], evidence: {}
          },
          invalidDetail: 'the pointer is not a single Markdown link'
        }));
      });

      it('exits 1 on a gh error and does not re-run the resolver', async () => {
        updateIssue.and.rejectWith(new Error('HTTP 502'));

        const { stdout, code } = await discuss(['fix', HUB, 'abort']);

        expect(code).toEqual(1);
        expect(stdout).toEqual('');
        expect(stderr.write).toHaveBeenCalledWith('Error: HTTP 502\n');
        expect(resolver.explain).toHaveBeenCalledTimes(1);
      });

      it('exits 1 on a guard refusal and leaves the issue unchanged', async () => {
        getIssue.and.callFake(async () => {
          bodyReads += 1;

          return { body: bodyReads === 1 ? '## Context\n' : `${OTHER_POINTER}\n` };
        });
        resolver.explain.and.callFake(async () => ({
          result: {
            state: 'none', hub: null, parts: [], missing_parts: [], reason: null,
            source_line: null, warnings: [], evidence: {}
          },
          invalidDetail: null
        }));

        const { code } = await call({
          answers: ['add_pointer', HUB], args: ['7', '--context', 'split', '--implementation-split']
        });

        expect(code).toEqual(1);
        expect(stderr.write.calls.mostRecent().args[0]).toContain('refusing to push');
        expect(updateIssue).not.toHaveBeenCalled();
        expect(resolver.explain).toHaveBeenCalledTimes(1);
      });
    });

    describe('when the resolver or fetch fails', () => {
      it('exits 1 with the error on stderr', async () => {
        getIssue.and.rejectWith(new Error('Error: could not fetch issue'));

        const { code, stdout } = await discuss([]);

        expect(code).toEqual(1);
        expect(stdout).toEqual('');
        expect(stderr.write).toHaveBeenCalled();
      });
    });

    describe('usage errors', () => {
      const usage = [
        ['a missing context', ['7']],
        ['an unknown context', ['7', '--context', 'other']],
        ['a non-numeric id', ['abc', '--context', 'discuss']],
        ['an unknown flag', ['7', '--context', 'discuss', '--nope']],
        ['a valueless --restore', ['7', '--context', 'discuss', '--restore']],
        ['two action flags', ['7', '--context', 'discuss', '--repoint', '--fix-path', HUB]]
      ];

      usage.forEach(([name, args]) => {
        it(`exit 1 for ${name}`, async () => {
          const { code, stdout } = await call({ args });

          expect(code).toEqual(1);
          expect(stdout).toEqual('');
          expect(stderr.write.calls.mostRecent().args[0]).toContain('Usage: spec-dialogue');
          expect(getIssue).not.toHaveBeenCalled();
        });
      });

      it('accepts the flags in any order', async () => {
        await addSpec();

        const { stdout, code } = await call({ args: ['7', '--implementation-split', '--context', 'split'] });

        expect(code).toEqual(0);
        expect(stdout).toContain('STATE=ready');
      });
    });
  });

  it('does not write the hub file of a restore when only proceed is chosen', async () => {
    await addThenDeleteSpec();
    await writeFile(path.join(repo.repoPath, 'untouched.txt'), 'x');

    await discuss(['proceed']);

    expect(await repo.git('status', '--porcelain')).toEqual('?? untouched.txt\n');
  });
});
