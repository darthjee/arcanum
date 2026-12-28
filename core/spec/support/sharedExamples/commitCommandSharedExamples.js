import { commitCommandRepoFixture } from '../factories/commitCommandSetup.js';
import { fakeConfigChain, fakeGitExecFileAsync } from '../factories/commitCommandFixtures.js';

// Cases asserted identically by the three commit command spec
// directories, except the commit message ones (see
// `commitMessageSharedExamples.js`). Every function here defines a
// whole `describe` block whose name starts with the command's name.
// `command` is one of the descriptions of `commitCommandSetup.js`.

const REFUSAL = 'refusing to push: no current branch (detached HEAD?)';

/**
 * Build the command under test over fresh fakes.
 * @param {object} command - the command's description.
 * @param {string} repoPath - the temp repo root.
 * @param {object} [overrides] - `branch` for the fake `git`, plus any
 *   further collaborators.
 * @returns {{instance: object, execFileAsync: Function}} the command
 *   and its fake `execFileAsync`.
 */
function build(command, repoPath, { branch, ...collaborators } = {}) {
  const execFileAsync = fakeGitExecFileAsync({ ...command.execFileAsyncOpts, branch });
  const configChain = fakeConfigChain({ omitModelCoauthor: false });
  const instance = new command.CommandClass({ repoPath }, { execFileAsync, configChain, ...collaborators });

  return { instance, execFileAsync };
}

/**
 * The argument validation cases.
 * @param {object} command - the command's description.
 * @returns {void}
 */
export function itValidatesArguments(command) {
  describe(`${command.name} #run argument validation`, () => {
    const state = commitCommandRepoFixture(command);

    command.argNames.forEach((name, index) => {
      it(`throws the usage message when ${name} is missing`, async () => {
        const { instance, execFileAsync } = build(command, state.repoPath);
        const brokenArgs = command.args(state);

        brokenArgs[index] = '';

        await expectAsync(instance.run(...brokenArgs)).toBeRejectedWithError(command.usage);
        expect(execFileAsync).not.toHaveBeenCalled();
      });
    });

    it('throws the usage message when repoPath is missing', async () => {
      const { instance, execFileAsync } = build(command, '');

      await expectAsync(instance.run(...command.args(state))).toBeRejectedWithError(command.usage);
      expect(execFileAsync).not.toHaveBeenCalled();
    });
  });
}

/**
 * The detached HEAD refusal cases.
 * @param {object} command - the command's description.
 * @param {object} options - what differs between commands.
 * @param {string} options.title - the first case's title.
 * @param {Function} options.args - `(state) => string[]`, the first
 *   case's `#run` arguments.
 * @param {boolean} [options.spyOnTrailers] - also assert the first case
 *   never builds the coauthor trailers.
 * @returns {void}
 */
export function itRefusesDetachedHead(command, { title, args, spyOnTrailers = false }) {
  describe(`${command.name} #run detached HEAD`, () => {
    const state = commitCommandRepoFixture(command);

    it(title, async () => {
      const coauthorTrailers = spyOnTrailers
        ? { lines: jasmine.createSpy('lines').and.resolveTo([]) }
        : undefined;
      const { instance, execFileAsync } = build(command, state.repoPath, { branch: '', coauthorTrailers });

      await expectAsync(instance.run(...args(state))).toBeRejectedWithError(REFUSAL);
      expect(execFileAsync.calls.allArgs().map(([, gitArgs]) => gitArgs[0])).toEqual(['branch']);
      if (spyOnTrailers) {
        expect(coauthorTrailers.lines).not.toHaveBeenCalled();
      }
    });

    it('refuses through an injected gitClient without running any git command', async () => {
      const gitClient = {
        requireCurrentBranch: jasmine.createSpy('requireCurrentBranch').and.rejectWith(new Error(REFUSAL)),
        pushCurrentBranch: jasmine.createSpy('pushCurrentBranch')
      };
      const { instance, execFileAsync } = build(command, state.repoPath, { gitClient });

      await expectAsync(instance.run(...command.args(state))).toBeRejectedWithError(REFUSAL);
      expect(execFileAsync).not.toHaveBeenCalled();
      expect(gitClient.pushCurrentBranch).not.toHaveBeenCalled();
    });
  });
}

/**
 * The commit and push stdout concatenation case. A command that does
 * not stage fails on any `git add` call.
 * @param {object} command - the command's description.
 * @returns {void}
 */
export function itConcatenatesCommitAndPushOutput(command) {
  const commitOutput = `[my-branch abc1234] ${command.subject}\n`;
  const pushOutput = 'branch \'my-branch\' set up to track \'origin/my-branch\'.\n';

  describe(`${command.name} #run commit + push stdout concatenation`, () => {
    const state = commitCommandRepoFixture(command);

    it('returns the concatenation of commit stdout and push stdout, and pushes the current branch', async () => {
      const outputs = { commit: commitOutput, branch: 'my-branch\n', push: pushOutput };

      if (command.execFileAsyncOpts.stagesAdd !== false) {
        outputs.add = '';
      }

      const execFileAsync = jasmine.createSpy('execFileAsync').and.callFake(async (cmd, args) => {
        if (Object.hasOwn(outputs, args[0])) {
          return { stdout: outputs[args[0]] };
        }

        throw new Error(`unexpected git invocation: ${JSON.stringify(args)}`);
      });
      const configChain = fakeConfigChain({ agentEmail: undefined, omitModelCoauthor: false });
      const { repoPath } = state;
      const instance = new command.CommandClass({ repoPath }, { execFileAsync, configChain });

      const result = await instance.run(...command.args(state));

      expect(result).toEqual(commitOutput + pushOutput);
      expect(execFileAsync).toHaveBeenCalledWith('git', ['branch', '--show-current'], { cwd: repoPath });
      expect(execFileAsync).toHaveBeenCalledWith(
        'git', ['push', '-u', 'origin', 'my-branch:my-branch'], { cwd: repoPath }
      );
    });
  });
}
