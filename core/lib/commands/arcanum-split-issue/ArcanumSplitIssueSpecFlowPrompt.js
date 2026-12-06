import ConfigChain from '../../../../shared/lib/config/ConfigChain.js';
import DispatchFailure from '../../utils/errors/DispatchFailure.js';
import TtyPrompt from '../../utils/io/TtyPrompt.js';
import SplitFlowConfig, { SPEC_FLOWS } from '../../utils/config/SplitFlowConfig.js';
import SplitManifest from './SplitManifest.js';

const USAGE = 'Usage: spec_flow_prompt.sh <repo_path> --issue <id> [--recorded | --set <flow>]';
const DEFAULT_TTY_DEVICE = '/dev/tty';
const ID_PATTERN = /^[0-9]+$/;
const EXIT_OK = 0;
const EXIT_ERROR = 1;
const EXIT_INVALID = 2;
const EXIT_CHAT = 3;
const EXIT_NO_TTY = 4;
const EXIT_DISMISSED = 130;
const CHAT = 'chat';

/**
 * The flow menu, in TTY order: the one table the TTY menu and the exit-`4`
 * `OPTION=` lines are both built from. The skill maps each id to the same
 * label for its `AskUserQuestion` fallback.
 * @type {Array<{id: string, label: string}>}
 */
export const FLOW_OPTIONS = Object.freeze([
  Object.freeze({ id: 'specs-first', label: 'Flow A: specs first, implementation in a later split' }),
  Object.freeze({ id: 'specs-inline', label: 'Flow B: specs and implementation issues now' }),
  Object.freeze({ id: 'none', label: 'Flow C: no spec (today\'s split)' }),
  Object.freeze({ id: CHAT, label: 'Chat' })
]);

/** Raised for a usage error, so `evaluate` can report it as exit `1`. */
class UsageError extends Error {}

/**
 * Native-only `arcanum-split-issue-spec-flow-prompt` entrypoint
 * (`arcanum-split-issue/scripts/spec_flow_prompt.sh`): asks the split's
 * flow question (Flow A: specs first, Flow B: specs and implementation
 * issues now, Flow C: no spec, or Chat) and records the answer in the
 * split manifest. Follows the "Output contract" of
 * `docs/agents/architecture/spec-pipeline.md#the-splits-flow-question`.
 * Host-only: it owns the real `/dev/tty`.
 *
 * Ctrl-C keeps the default SIGINT disposition (the terminal read is
 * synchronous, so a JavaScript handler would swallow it): the process dies
 * on the spot, the shell sees `130`, and nothing was printed or recorded.
 */
class ArcanumSplitIssueSpecFlowPrompt {
  /**
   * @param {import('../../context/RepoContext.js').default} repoContext -
   *   the target repo's context (provides `repoPath`).
   * @param {object} [deps] - injectable collaborators, for testing.
   * @param {object} [deps.env] - the environment (`ARCANUM_TTY_DEVICE`,
   *   and `CLAUDE_CONFIG_DIR`/`HOME` for the global config tier).
   * @param {{write: (chunk: string) => boolean}} [deps.stderr] - where the
   *   stderr lines and config warnings go.
   * @param {SplitFlowConfig} [deps.splitFlowConfig] - the flow config reader.
   * @param {(device: string) => TtyPrompt} [deps.ttyFactory] - builds the
   *   prompt over the given terminal device.
   */
  constructor(repoContext, {
    env = process.env,
    stderr = process.stderr,
    splitFlowConfig = new SplitFlowConfig({ configChain: new ConfigChain({ env }), stderr }),
    ttyFactory = (device) => new TtyPrompt({ device })
  } = {}) {
    this._repoContext = repoContext;
    this._env = env;
    this._stderr = stderr;
    this._splitFlowConfig = splitFlowConfig;
    this._ttyFactory = ttyFactory;
  }

  /**
   * CLI entrypoint: evaluates the command, writes its stderr lines and
   * maps its exit code onto the dispatch contract.
   * @param {...string} args - `--issue <id> [--recorded | --set <flow>]`.
   * @returns {Promise<string>} the stdout lines (exit `0`).
   * @throws {DispatchFailure} with the stdout lines and the exit code
   *   (`1`, `2`, `3`, `4` or `130`) on every non-zero outcome.
   */
  async run(...args) {
    const { stdout, stderr, exitCode } = await this.evaluate(args);

    if (stderr) {
      this._stderr.write(stderr);
    }

    if (exitCode !== EXIT_OK) {
      throw new DispatchFailure(stdout, exitCode);
    }

    return stdout;
  }

  /**
   * Runs the whole command without printing anything itself.
   * @param {string[]} args - the raw flags.
   * @returns {Promise<{stdout: string, stderr: string, exitCode: number}>}
   *   the outcome.
   */
  async evaluate(args) {
    try {
      const options = this._parse(args);
      const manifest = new SplitManifest(this._repoContext.repoPath, options.issueId);

      if (options.recorded) {
        return await this._recorded(manifest);
      }

      if (options.set !== null) {
        return await this._set(manifest, options.set);
      }

      return await this._prompt(manifest);
    } catch (error) {
      if (error instanceof UsageError) {
        return this._outcome('', `Error: ${error.message}\n${USAGE}\n`, EXIT_ERROR);
      }

      return this._outcome('', `Error: ${error.message}\n`, EXIT_ERROR);
    }
  }

  /**
   * @param {string[]} args - the raw flags.
   * @returns {{issueId: string, recorded: boolean, set: (string|null)}} the options.
   * @throws {UsageError} on any usage error.
   */
  _parse(args) {
    const options = { issueId: '', recorded: false, set: null };
    let index = 0;

    while (index < args.length) {
      const flag = args[index];

      if (flag === '--recorded') {
        options.recorded = true;
        index += 1;
      } else if (flag === '--issue' || flag === '--set') {
        if (index + 1 >= args.length) {
          throw new UsageError(`${flag} requires a value`);
        }

        options[flag === '--issue' ? 'issueId' : 'set'] = args[index + 1];
        index += 2;
      } else {
        throw new UsageError(`unknown argument '${flag}'`);
      }
    }

    this._validate(options);

    return options;
  }

  /**
   * @param {{issueId: string, recorded: boolean, set: (string|null)}} options - the parsed options.
   * @returns {void}
   * @throws {UsageError} on a missing or non-numeric id, or on
   *   `--recorded` combined with `--set`.
   */
  _validate({ issueId, recorded, set }) {
    if (!this._repoContext.repoPath) {
      throw new UsageError('<repo_path> is required');
    }

    if (!ID_PATTERN.test(issueId)) {
      throw new UsageError('--issue <id> is required and must be a number');
    }

    if (recorded && set !== null) {
      throw new UsageError('--recorded and --set cannot be combined');
    }
  }

  /**
   * `--recorded`: read-only, never prompts and never reads config.
   * @param {SplitManifest} manifest - the split manifest.
   * @returns {Promise<{stdout: string, stderr: string, exitCode: number}>} the outcome.
   */
  async _recorded(manifest) {
    const recorded = await manifest.read();

    return this._outcome(`FLOW=${recorded?.flow ?? ''}\nHUB=${recorded?.hub ?? ''}\n`, '', EXIT_OK);
  }

  /**
   * `--set <flow>`: records a Chat or fallback answer.
   * @param {SplitManifest} manifest - the split manifest.
   * @param {string} flow - the flow to record.
   * @returns {Promise<{stdout: string, stderr: string, exitCode: number}>} the outcome.
   */
  async _set(manifest, flow) {
    if (!SPEC_FLOWS.includes(flow)) {
      return this._outcome(
        '', `Error: invalid flow '${flow}' (expected one of ${SPEC_FLOWS.join(', ')})\n`, EXIT_INVALID
      );
    }

    await manifest.setFlow(flow);

    return this._outcome(`FLOW=${flow}\n`, '', EXIT_OK);
  }

  /**
   * Prompt mode: resolves the config, then answers from it or asks on the
   * terminal.
   * @param {SplitManifest} manifest - the split manifest.
   * @returns {Promise<{stdout: string, stderr: string, exitCode: number}>} the outcome.
   */
  async _prompt(manifest) {
    const config = await this._splitFlowConfig.resolve(this._repoContext.repoPath);
    const mustAsk = config.askSpecFlow || config.specFlowInvalid;

    if (!mustAsk) {
      await manifest.setFlow(config.specFlow);

      return this._outcome(`FLOW=${config.specFlow}\nSOURCE=${config.specFlowTier}\n`, '', EXIT_OK);
    }

    const device = this._env.ARCANUM_TTY_DEVICE || DEFAULT_TTY_DEVICE;
    const tty = this._ttyFactory(device);

    if (!tty.open()) {
      return this._fallback(config.specFlow);
    }

    const choice = this._askOnTty(tty, config.specFlow);

    if (choice === null) {
      return this._outcome('', '', EXIT_DISMISSED);
    }

    if (choice === CHAT) {
      return this._outcome(`CHOICE=${CHAT}\n`, '', EXIT_CHAT);
    }

    await manifest.setFlow(choice);

    return this._outcome(`FLOW=${choice}\nSOURCE=prompt\n`, '', EXIT_OK);
  }

  /**
   * @param {string} defaultFlow - the pre-selected flow.
   * @returns {{stdout: string, stderr: string, exitCode: number}} the exit-`4`
   *   outcome: `FALLBACK=chat`, `DEFAULT=` and one `OPTION=<id>` per menu entry.
   */
  _fallback(defaultFlow) {
    const options = FLOW_OPTIONS.map(({ id }) => `OPTION=${id}\n`).join('');

    return this._outcome(`FALLBACK=${CHAT}\nDEFAULT=${defaultFlow}\n${options}`, '', EXIT_NO_TTY);
  }

  /**
   * Shows the menu and reads one answer. A terminal that fails or closes
   * mid-prompt is a dismissal.
   * @param {TtyPrompt} tty - the open terminal.
   * @param {string} defaultFlow - the pre-selected flow.
   * @returns {(string|null)} the chosen option id, or `null` on a dismissal.
   */
  _askOnTty(tty, defaultFlow) {
    const defaultNumber = FLOW_OPTIONS.findIndex(({ id }) => id === defaultFlow) + 1;

    try {
      tty.write(this._menu(defaultNumber));

      return tty.ask(
        `Choose an option [${defaultNumber}]: `,
        (answer) => this._pick(answer, defaultNumber)
      );
    } catch {
      return null;
    } finally {
      tty.close();
    }
  }

  /**
   * @param {number} defaultNumber - the pre-selected option's number.
   * @returns {string} the numbered menu.
   */
  _menu(defaultNumber) {
    const lines = FLOW_OPTIONS.map(({ label }, index) => {
      const marker = index + 1 === defaultNumber ? ' (default)' : '';

      return `  ${index + 1}) ${label}${marker}`;
    });

    return `\nHow should this split treat specs?\n${lines.join('\n')}\n`;
  }

  /**
   * @param {string} answer - one trimmed line read from the terminal.
   * @param {number} defaultNumber - the pre-selected option's number.
   * @returns {(string|undefined)} the option id, or `undefined` to re-ask.
   *   An empty answer picks the default; otherwise the option's number or
   *   its id.
   */
  _pick(answer, defaultNumber) {
    const wanted = answer.toLowerCase();

    if (wanted === '') {
      return FLOW_OPTIONS[defaultNumber - 1].id;
    }

    if (/^\d+$/.test(wanted)) {
      return FLOW_OPTIONS[Number(wanted) - 1]?.id;
    }

    return FLOW_OPTIONS.find(({ id }) => id === wanted)?.id;
  }

  /**
   * @param {string} stdout - the stdout lines.
   * @param {string} stderr - the stderr lines.
   * @param {number} exitCode - the exit code.
   * @returns {{stdout: string, stderr: string, exitCode: number}} the outcome.
   */
  _outcome(stdout, stderr, exitCode) {
    return { stdout, stderr, exitCode };
  }
}

export default ArcanumSplitIssueSpecFlowPrompt;
