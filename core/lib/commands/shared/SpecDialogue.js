import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import GuardedIssueBodyPush from '../../services/GuardedIssueBodyPush.js';
import DispatchFailure from '../../utils/errors/DispatchFailure.js';
import Origin from '../../utils/git/Origin.js';
import TtyPrompt from '../../utils/io/TtyPrompt.js';
import SpecDialogueMenu from '../../utils/spec-hub/SpecDialogueMenu.js';
import SpecHubPointer from '../../utils/spec-hub/SpecHubPointer.js';
import SpecResolver from '../../utils/spec-hub/SpecResolver.js';
import SpecRestore from '../../utils/spec-hub/SpecRestore.js';
import IssueClientFactory from '../../utils/github/IssueClientFactory.js';
import IssueText from '../../utils/issue/IssueText.js';

const USAGE = 'Usage: spec-dialogue <repo_path> <issue_id> --context discuss|plan|split '
  + '[--implementation-split] [--restore <commit> | --fix-path <path> | --repoint | --add-pointer-path <path>]';

const ID_PATTERN = /^[0-9]+$/;

const CONTEXTS = ['discuss', 'plan', 'split'];

/** The action flags that take a value, and the choice each one performs. */
const VALUE_ACTIONS = {
  '--restore': 'restore',
  '--fix-path': 'fix',
  '--add-pointer-path': 'add_pointer'
};

const DEFAULT_TTY_DEVICE = '/dev/tty';

const EXIT_CHAT = 3;
const EXIT_NO_TTY = 4;
const EXIT_REJECTED = 2;
const EXIT_ERROR = 1;

/** The choices that need a path, asked on the TTY. */
const PATH_CHOICES = ['fix', 'add_pointer'];

/** The choices that end the dialogue without touching the repo or the issue. */
const PLAIN_CHOICES = ['write', 'proceed', 'normal_split', 'abort'];

/** Raised for a usage error, so `run` can report it as exit `1`. */
class UsageError extends Error {}

/**
 * Native-only `spec-dialogue` entrypoint (`arcanum/_lib/spec_dialogue.sh`):
 * the shared resolver dialogue of
 * `docs/agents/architecture/spec-pipeline.md#the-resolver-dialogue`.
 * It resolves the spec an issue's `**Spec hub:**` pointer declares, and on
 * `not_ready` offers the options of
 * `docs/agents/architecture/spec-pipeline.md#spec-dialogue` on `/dev/tty`
 * (or, without one, reports them for the skill's `AskUserQuestion`),
 * carrying out Restore, Fix, Repoint and Add the pointer itself. Pointer
 * changes go through the push guard in-process. Host-only: it needs the
 * terminal.
 *
 * Ctrl-C is deliberately left to the default SIGINT disposition: the
 * terminal read is synchronous, so a JavaScript handler would swallow the
 * signal until the next line was typed. The default kills the process
 * on the spot (the shell sees `130`) with nothing printed, since stdout is
 * only written once the dialogue returns.
 */
class SpecDialogue {
  /**
   * @param {import('../../context/RepoContext.js').default} repoContext -
   *   the target repo's context (provides `repoPath`).
   * @param {object} [deps] - injectable collaborators, for testing.
   * @param {object} [deps.env] - the environment (`ARCANUM_TTY_DEVICE`).
   * @param {IssueClientFactory} [deps.issueClientFactory] - the issue client provider.
   * @param {SpecResolver} [deps.resolver] - the spec resolver.
   * @param {SpecRestore} [deps.restore] - the spec restorer.
   * @param {GuardedIssueBodyPush} [deps.push] - the guarded body push.
   * @param {TtyPrompt} [deps.tty] - the terminal prompt.
   * @param {Function} [deps.execFileAsync] - promisified `execFile`, used
   *   to order deletion commits.
   * @param {{write: (chunk: string) => boolean}} [deps.stderr] - where error
   *   lines go.
   */
  constructor(repoContext, {
    env = process.env,
    issueClientFactory = new IssueClientFactory(),
    resolver = new SpecResolver({ repoPath: repoContext.repoPath }),
    restore = new SpecRestore({ repoPath: repoContext.repoPath }),
    push = new GuardedIssueBodyPush({ origin: new Origin(), issueClientFactory }),
    tty = new TtyPrompt({ device: env.ARCANUM_TTY_DEVICE || DEFAULT_TTY_DEVICE }),
    execFileAsync = promisify(execFile),
    stderr = process.stderr
  } = {}) {
    this._repoContext = repoContext;
    this._issueClientFactory = issueClientFactory;
    this._resolver = resolver;
    this._restore = restore;
    this._push = push;
    this._tty = tty;
    this._execFileAsync = execFileAsync;
    this._stderr = stderr;
    this._ttyOpen = null;
  }

  /**
   * Run the dialogue for issue `issueId`.
   * @param {string} issueId - the numeric issue id.
   * @param {...string} flags - `--context discuss|plan|split` and, in any
   *   order, `--implementation-split` and at most one of `--restore
   *   <commit>`, `--fix-path <path>`, `--repoint`, `--add-pointer-path <path>`.
   * @returns {Promise<string>} the `KEY=value` lines of a resolved state or
   *   a choice (exit `0`).
   * @throws {DispatchFailure} with the stdout lines and exit code `1`
   *   (error), `2` (action flag rejected), `3` (chat) or `4` (no TTY).
   */
  async run(issueId, ...flags) {
    const session = { restored: [], lines: [], issueId };

    try {
      const options = SpecDialogue.#parse(issueId, flags);

      await this.#loop(options, session);

      return SpecDialogue.#render(session.lines);
    } catch (error) {
      if (error instanceof DispatchFailure) {
        throw error;
      }

      const message = error instanceof UsageError ? `${error.message}\n${USAGE}` : error.message;

      this._stderr.write(`Error: ${SpecDialogueMenu.clean(message)}\n`);
      throw new DispatchFailure(SpecDialogue.#render(SpecDialogue.#restoredLines(session)), EXIT_ERROR);
    } finally {
      this.#closeTty();
    }
  }

  /**
   * Resolve, prompt and act until a terminal state or choice.
   * @param {object} options - the parsed options.
   * @param {object} session - the lines emitted so far.
   * @returns {Promise<void>} resolves on a terminal result.
   * @throws {DispatchFailure} on every non-zero outcome.
   */
  async #loop(options, session) {
    let action = options.action;

    for (;;) {
      const { result, invalidDetail } = await this.#resolve(options.issueId);
      const menu = await this.#menu(result, invalidDetail, options);

      if (!menu) {
        SpecDialogue.#rejectIfActed(action, result);
        session.lines.push(...SpecDialogue.#stateLines(result));

        return;
      }

      const decision = action
        ? SpecDialogue.#decideFlag(menu, action)
        : await this.#decide(menu, session);

      action = null;

      if (!(await this.#carryOut(decision, menu, session))) {
        return;
      }
    }
  }

  /**
   * Fetch the live body and resolve it.
   * @param {string} issueId - the issue id.
   * @returns {Promise<{result: object, invalidDetail: (string|null)}>} the resolution.
   */
  async #resolve(issueId) {
    const client = this._issueClientFactory.issueClient(this._repoContext.repoPath);
    const issue = await client.getIssue(issueId);

    return this._resolver.explain(IssueText.rawString(issue.body));
  }

  /**
   * Build the menu of a resolution, picking the latest deletion commit.
   * @param {object} result - the resolver's result.
   * @param {(string|null)} invalidDetail - what made the pointer invalid.
   * @param {object} options - the parsed options.
   * @returns {Promise<(object|null)>} the menu, or `null` when nothing is asked.
   */
  async #menu(result, invalidDetail, options) {
    const commits = SpecDialogueMenu.deletionCommits(result);
    const commit = commits.length > 1 ? await this.#latest(commits) : (commits[0] ?? null);

    return SpecDialogueMenu.build(result, invalidDetail, { ...options, commit });
  }

  /**
   * The most recent of several commits.
   * @param {string[]} commits - the commits.
   * @returns {Promise<string>} the latest one; the first on any git failure.
   */
  async #latest(commits) {
    try {
      const { stdout } = await this._execFileAsync(
        'git',
        ['-C', this._repoContext.repoPath, 'rev-list', '--no-walk=sorted', ...commits]
      );
      const [latest] = String(stdout).split('\n');

      return commits.includes(latest) ? latest : commits[0];
    } catch {
      return commits[0];
    }
  }

  /**
   * A flag with nothing to act on is rejected.
   * @param {(object|null)} action - the action flag of this call.
   * @param {object} result - the terminal result.
   * @returns {void}
   * @throws {DispatchFailure} exit `2` when an action flag was given.
   */
  static #rejectIfActed(action, result) {
    if (action) {
      throw SpecDialogue.#rejected(`${action.flag} does not apply: the spec state is ${result.state}`);
    }
  }

  /**
   * Validate an action flag against the fresh menu.
   * @param {object} menu - the menu.
   * @param {{choice: string, flag: string, value: (string|undefined)}} action - the flag.
   * @returns {{choice: string, value: (string|undefined)}} the decision.
   * @throws {DispatchFailure} exit `2` when the flag cannot be honoured.
   */
  static #decideFlag(menu, { choice, flag, value }) {
    if (!menu.choices.includes(choice)) {
      throw SpecDialogue.#rejected(`${flag} does not apply to the current spec state`);
    }

    if (choice === 'restore' && !menu.commits.includes(value)) {
      throw SpecDialogue.#rejected(`${flag} ${value}: it is not a deletion commit in the evidence`);
    }

    if (PATH_CHOICES.includes(choice)) {
      SpecDialogue.#validPath(value, flag);
    }

    return { choice, value };
  }

  /**
   * Ask on the TTY (or fall back) for the decision.
   * @param {object} menu - the menu.
   * @param {object} session - the lines emitted so far.
   * @returns {Promise<{choice: string, value: (string|undefined)}>} the decision.
   * @throws {DispatchFailure} exit `4` when there is no TTY.
   */
  async #decide(menu, session) {
    if (!this.#openTty()) {
      throw new DispatchFailure(SpecDialogue.#render(SpecDialogue.#fallbackLines(menu, session)), EXIT_NO_TTY);
    }

    this.#show(menu);

    const choice = this.#ask('Choose an option: ', (answer) => SpecDialogue.#pick(menu, answer)) ?? 'abort';

    if (!PATH_CHOICES.includes(choice)) {
      return { choice };
    }

    const value = this.#ask(
      'Spec hub path (docs/agents/specs/<topic>/specs.md or docs/agents/specs/<topic>.md): ',
      (answer) => this.#acceptPath(answer)
    );

    return value === null ? { choice: 'abort' } : { choice, value };
  }

  /**
   * Perform a decision.
   * @param {{choice: string, value: (string|undefined)}} decision - what to do.
   * @param {object} menu - the menu it was made on.
   * @param {object} session - the lines emitted so far.
   * @returns {Promise<boolean>} true when the dialogue goes on with a fresh resolution.
   * @throws {DispatchFailure} exit `3` on chat.
   */
  async #carryOut({ choice, value }, menu, session) {
    if (choice === 'chat') {
      throw new DispatchFailure(
        SpecDialogue.#render([...SpecDialogue.#restoredLines(session), ['CHOICE', 'chat']]),
        EXIT_CHAT
      );
    }

    const extra = SpecDialogue.#extra(choice, menu, value);

    session.lines.push(...SpecDialogue.#choiceLines(menu, choice, extra));

    if (PLAIN_CHOICES.includes(choice)) {
      return false;
    }

    await this.#act(choice, menu, extra.path ?? extra.commit, session);

    return true;
  }

  /**
   * The `PATH=` or `COMMIT=` a choice reports.
   * @param {string} choice - the choice.
   * @param {object} menu - its menu.
   * @param {(string|undefined)} value - the flag or typed value.
   * @returns {{path: (string|undefined), commit: (string|undefined)}} the extras.
   */
  static #extra(choice, menu, value) {
    const extras = {
      write: { path: menu.hub },
      restore: { commit: value ?? menu.commit },
      repoint: { path: menu.renamedTo },
      fix: { path: value },
      add_pointer: { path: value }
    };

    return extras[choice] ?? {};
  }

  /**
   * Run Restore, Repoint, Fix or Add the pointer.
   * @param {string} choice - the choice.
   * @param {object} menu - its menu.
   * @param {string} target - the commit (Restore) or the hub path.
   * @param {object} session - the lines emitted so far.
   * @returns {Promise<void>} resolves once done.
   */
  async #act(choice, menu, target, session) {
    if (choice === 'restore') {
      const paths = menu.reason === 'partial' ? menu.missing : null;
      const restored = await this._restore.restore({ hub: menu.hub, commit: target, paths });

      session.restored.push(...restored);
      session.lines.push(...restored.map((file) => ['RESTORED', file]));

      return;
    }

    await this._push.pushPointer(
      this._repoContext.repoPath, session.issueId, target, { allowChange: choice !== 'add_pointer' }
    );
  }
  /**
   * Show the messages and the numbered menu on the TTY.
   * @param {object} menu - the menu.
   * @returns {void}
   */
  #show(menu) {
    const lines = menu.messages.map((message) => SpecDialogueMenu.clean(message));
    const options = menu.choices.map((choice, index) => `  ${index + 1}) ${SpecDialogueMenu.label(choice, menu)}`);

    this.#write(`\n${[...lines, '', ...options].join('\n')}\n`);
  }

  /**
   * Parse a menu answer: the option's number or its name.
   * @param {object} menu - the menu.
   * @param {string} answer - the trimmed answer.
   * @returns {(string|undefined)} the choice, or `undefined` to re-ask.
   */
  static #pick(menu, answer) {
    const wanted = answer.toLowerCase().replace(/[\s-]+/g, '_');
    const byNumber = /^\d+$/.test(wanted) ? menu.choices[Number(wanted) - 1] : undefined;

    return byNumber ?? menu.choices.find((choice) => choice === wanted);
  }

  /**
   * Parse a typed hub path, explaining a rejection on the TTY.
   * @param {string} answer - the trimmed answer.
   * @returns {(string|undefined)} the path, or `undefined` to re-ask.
   */
  #acceptPath(answer) {
    try {
      SpecHubPointer.format(answer);

      return answer;
    } catch (error) {
      this.#write(`Rejected: ${SpecDialogueMenu.clean(error.message)}\n`);

      return undefined;
    }
  }

  /**
   * Ask one question on the TTY. A closed or failing terminal is a dismissal.
   * @param {string} question - the prompt.
   * @param {Function} parse - maps an answer to a result, or `undefined` to re-ask.
   * @returns {(string|null)} the result, or `null` on a dismissal.
   */
  #ask(question, parse) {
    try {
      return this._tty.ask(question, parse);
    } catch {
      return null;
    }
  }

  /**
   * Write to the TTY, ignoring a terminal that has gone away.
   * @param {string} text - the text.
   * @returns {void}
   */
  #write(text) {
    try {
      this._tty.write(text);
    } catch {
      // The terminal is gone; the next read reports the dismissal.
    }
  }

  /**
   * Open the TTY once per run.
   * @returns {boolean} whether it is usable.
   */
  #openTty() {
    this._ttyOpen ??= this._tty.open();

    return this._ttyOpen;
  }

  /**
   * Close the TTY if this run opened it.
   * @returns {void}
   */
  #closeTty() {
    if (this._ttyOpen) {
      this._tty.close();
    }

    this._ttyOpen = null;
  }

  /**
   * Parse and validate the arguments.
   * @param {string} issueId - the issue id.
   * @param {string[]} flags - the flags.
   * @returns {{issueId: string, context: string, implementationSplit: boolean,
   *   action: (object|null)}} the options.
   * @throws {UsageError} on any usage error.
   */
  static #parse(issueId, flags) {
    if (!ID_PATTERN.test(issueId ?? '')) {
      throw new UsageError('the issue id must be numeric');
    }

    const options = { issueId, context: null, implementationSplit: false, action: null };
    const rest = [...flags];

    while (rest.length > 0) {
      SpecDialogue.#readFlag(options, rest.shift(), rest);
    }

    if (!CONTEXTS.includes(options.context)) {
      throw new UsageError('--context discuss|plan|split is required');
    }

    if (options.implementationSplit && options.context !== 'split') {
      throw new UsageError('--implementation-split only applies to --context split');
    }

    return options;
  }

  /**
   * Read one flag (and its value) into the options.
   * @param {object} options - the options being built.
   * @param {string} flag - the flag.
   * @param {string[]} rest - the flags still to read; a value is taken off it.
   * @returns {void}
   * @throws {UsageError} on an unknown or valueless flag, or a second action.
   */
  static #readFlag(options, flag, rest) {
    if (flag === '--implementation-split') {
      options.implementationSplit = true;
    } else if (flag === '--context' && rest.length > 0) {
      options.context = rest.shift();
    } else if (flag === '--repoint') {
      SpecDialogue.#setAction(options, { choice: 'repoint', flag });
    } else if (VALUE_ACTIONS[flag] && rest.length > 0) {
      SpecDialogue.#setAction(options, { choice: VALUE_ACTIONS[flag], flag, value: rest.shift() });
    } else {
      throw new UsageError(`unknown or incomplete argument '${flag}'`);
    }
  }

  /**
   * Record the action flag; only one is allowed.
   * @param {object} options - the options being built.
   * @param {object} action - the action.
   * @returns {void}
   * @throws {UsageError} when an action was already given.
   */
  static #setAction(options, action) {
    if (options.action) {
      throw new UsageError(`${action.flag} cannot be combined with ${options.action.flag}`);
    }

    options.action = action;
  }

  /**
   * Check a hub path with the shared pointer parser and allowlist.
   * @param {string} path - the path.
   * @param {string} flag - the flag it came from.
   * @returns {void}
   * @throws {DispatchFailure} exit `2` when the path is rejected.
   */
  static #validPath(path, flag) {
    try {
      SpecHubPointer.format(path);
    } catch (error) {
      throw SpecDialogue.#rejected(`${flag}: ${error.message}`);
    }
  }

  /**
   * The exit-`2` failure.
   * @param {string} reason - why the flag was rejected.
   * @returns {DispatchFailure} the failure.
   */
  static #rejected(reason) {
    return new DispatchFailure(SpecDialogue.#render([['REJECTED', reason]]), EXIT_REJECTED);
  }

  /**
   * The lines of a terminal state.
   * @param {object} result - the resolver's result.
   * @returns {Array<[string, string]>} the pairs.
   */
  static #stateLines(result) {
    if (result.state !== 'ready') {
      return [['STATE', result.state]];
    }

    return [['STATE', 'ready'], ['HUB', result.hub], ...result.parts.map((part) => ['PART', part])];
  }

  /**
   * The lines of a choice that was made.
   * @param {object} menu - its menu.
   * @param {string} choice - the choice.
   * @param {{path: (string|undefined), commit: (string|undefined)}} extra - `PATH=`/`COMMIT=`.
   * @returns {Array<[string, string]>} the pairs.
   */
  static #choiceLines(menu, choice, { path, commit }) {
    const lines = [['STATE', menu.state]];

    if (menu.reason) {
      lines.push(['REASON', menu.reason]);
    }

    lines.push(['CHOICE', choice]);

    if (path) {
      lines.push(['PATH', path]);
    }

    if (commit) {
      lines.push(['COMMIT', commit]);
    }

    return lines;
  }

  /**
   * The exit-`4` block.
   * @param {object} menu - the menu the TTY would have shown.
   * @param {object} session - the lines emitted so far.
   * @returns {Array<[string, string]>} the pairs.
   */
  static #fallbackLines(menu, session) {
    const lines = [['FALLBACK', 'chat'], ['STATE', menu.state]];

    if (menu.reason) {
      lines.push(['REASON', menu.reason]);
    }

    lines.push(...menu.messages.map((message) => ['MESSAGE', message]));

    if (menu.choices.includes('restore')) {
      lines.push(['COMMIT', menu.commit]);
    }

    if (menu.choices.includes('repoint')) {
      lines.push(['PATH', menu.renamedTo]);
    }

    return [
      ...lines,
      ...menu.choices.map((choice) => ['OPTION', choice]),
      ...SpecDialogue.#restoredLines(session)
    ];
  }

  /**
   * The `RESTORED=` lines of a session.
   * @param {{restored: string[]}} session - the session.
   * @returns {Array<[string, string]>} the pairs.
   */
  static #restoredLines(session) {
    return session.restored.map((file) => ['RESTORED', file]);
  }

  /**
   * Turn pairs into `KEY=value` lines with every value made safe.
   * @param {Array<[string, string]>} lines - the pairs.
   * @returns {string} the stdout text.
   */
  static #render(lines) {
    return lines.map(([key, value]) => `${key}=${SpecDialogueMenu.clean(value)}\n`).join('');
  }
}

export default SpecDialogue;
