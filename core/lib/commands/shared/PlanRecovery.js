import { execFile } from 'node:child_process';
import { readdir, readFile, rm, stat, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { promisify } from 'node:util';
import DispatchFailure from '../../utils/errors/DispatchFailure.js';
import TtyPrompt from '../../utils/io/TtyPrompt.js';
import PlanRecoveryMenu from '../../utils/spec-hub/PlanRecoveryMenu.js';
import SpecResolver from '../../utils/spec-hub/SpecResolver.js';
import SpecDrift from './SpecDrift.js';
import SpecPreflight from './SpecPreflight.js';
import IssueClientFactory from '../../utils/github/IssueClientFactory.js';

const USAGE = 'Usage: plan-recovery <repo_path> <issue_id> <plan_dir> [--diff | --restamp | --replan]';

const ID_PATTERN = /^[0-9]+$/;

/** The action flags, and the action each one performs. */
const ACTIONS = { '--diff': 'diff', '--restamp': 'restamp', '--replan': 'replan' };

const DEFAULT_TTY_DEVICE = '/dev/tty';

/** A column-0 revision stamp, as `auto-plan-issue` writes it. */
const STAMP_PATTERN = /^Spec revision: `sha256:[0-9a-f]{64}`/gm;

const NO_BASELINE = 'no baseline: the plan was never committed\n';

/** Large enough for any spec diff. */
const MAX_BUFFER = 64 * 1024 * 1024;

const EXIT_REJECTED = 2;
const EXIT_CHAT = 3;
const EXIT_NO_TTY = 4;

/**
 * Native-only `plan-recovery` entrypoint (`arcanum/_lib/plan_recovery.sh`):
 * recovers a plan the fix-step preflight blocks with `spec changed since
 * planning:`. Staleness comes from `SpecPreflight#inspect` in-process, so
 * `plan-issue` and the fix step never disagree. On a stale plan it shows
 * the spec diff since the plan's last commit and offers, on `/dev/tty`
 * (or, without one, reports them for the skill's `AskUserQuestion`),
 * re-plan, re-stamp (same hub, revision changed only), keep or chat; it
 * carries out re-plan and re-stamp itself. Host-only: it needs the
 * terminal.
 *
 * Ctrl-C is deliberately left to the default SIGINT disposition, as in
 * `SpecDialogue`: the terminal read is synchronous, so the default kills
 * the process on the spot (the shell sees `130`) with nothing printed.
 */
class PlanRecovery {
  /**
   * @param {import('../../context/RepoContext.js').default} repoContext -
   *   the target repo's context (provides `repoPath`).
   * @param {object} [deps] - injectable collaborators, for testing.
   * @param {object} [deps.env] - the environment (`ARCANUM_TTY_DEVICE`).
   * @param {IssueClientFactory} [deps.issueClientFactory] - the issue client provider.
   * @param {SpecResolver} [deps.resolver] - the spec resolver.
   * @param {SpecDrift} [deps.drift] - the plan drift checker.
   * @param {SpecPreflight} [deps.preflight] - the fix-step preflight.
   * @param {TtyPrompt} [deps.tty] - the terminal prompt.
   * @param {(file: string, args: string[], options: object) => Promise<{stdout: string}>} [deps.execFileAsync] -
   *   promisified `execFile`, for git.
   * @param {{write: (chunk: string) => boolean}} [deps.stderr] - where the
   *   reason of a rejected action flag goes.
   */
  constructor(repoContext, {
    env = process.env,
    issueClientFactory = new IssueClientFactory(),
    resolver = new SpecResolver({ repoPath: repoContext.repoPath }),
    drift = new SpecDrift(repoContext, { resolver }),
    preflight = new SpecPreflight(repoContext, { issueClientFactory, resolver, drift }),
    tty = new TtyPrompt({ device: env.ARCANUM_TTY_DEVICE || DEFAULT_TTY_DEVICE }),
    execFileAsync = promisify(execFile),
    stderr = process.stderr
  } = {}) {
    this._repoContext = repoContext;
    this._drift = drift;
    this._preflight = preflight;
    this._tty = tty;
    this._execFileAsync = execFileAsync;
    this._stderr = stderr;
    this._ttyOpen = null;
  }

  /**
   * Check the plan and recover it.
   * @param {string} issueId - the numeric issue id.
   * @param {string} planDir - the repo-relative plan directory.
   * @param {...string} flags - at most one of `--diff`, `--restamp`, `--replan`.
   * @returns {Promise<string>} the `KEY=value` lines (exit `0`), or the raw
   *   spec diff for `--diff`.
   * @throws {DispatchFailure} with exit code `2` (action flag rejected),
   *   `3` (chat) or `4` (no TTY).
   * @throws {Error} on a usage error or a failure (exit `1`).
   */
  async run(issueId, planDir, ...flags) {
    const { dir, action } = this.#parse(issueId, planDir, flags);
    const inspection = await this._preflight.inspect(issueId, dir);

    if (inspection.verdict !== 'changed') {
      return this.#notStale(action);
    }

    if (action === 'diff') {
      return this.#diff(inspection, dir);
    }

    const menu = PlanRecoveryMenu.build(inspection);

    if (action) {
      return this.#perform(action, menu, inspection, dir);
    }

    try {
      return await this.#prompt(menu, inspection, dir);
    } finally {
      this.#closeTty();
    }
  }

  /**
   * The answer for a plan that is not stale.
   * @param {(string|null)} action - the action flag's action, if any.
   * @returns {string} `STALE=false`, or nothing for `--diff`.
   * @throws {DispatchFailure} exit `2` for `--restamp` and `--replan`.
   */
  #notStale(action) {
    if (action === 'diff') {
      return '';
    }

    if (action) {
      throw this.#rejected(`--${action} does not apply: the plan is not stale`);
    }

    return PlanRecovery.#render([['STALE', 'false']]);
  }

  /**
   * Show the menu on the TTY (or fall back) and carry out the choice.
   * @param {object} menu - the menu.
   * @param {object} inspection - the preflight's result.
   * @param {string} dir - the plan directory.
   * @returns {Promise<string>} the output lines of the choice.
   * @throws {DispatchFailure} exit `3` on chat, `4` when there is no TTY.
   */
  async #prompt(menu, inspection, dir) {
    if (!this.#openTty()) {
      throw new DispatchFailure(PlanRecovery.#render(PlanRecovery.#fallbackLines(menu)), EXIT_NO_TTY);
    }

    const diff = await this.#diff(inspection, dir);

    this.#show(menu, diff);

    const choice = this.#ask((answer) => PlanRecoveryMenu.pick(menu, answer)) ?? 'keep';

    if (choice === 'chat') {
      throw new DispatchFailure(PlanRecovery.#render(PlanRecovery.#choiceLines(menu, 'chat')), EXIT_CHAT);
    }

    return this.#perform(choice, menu, inspection, dir);
  }

  /**
   * Carry out a choice.
   * @param {string} choice - `replan`, `restamp` or `keep`.
   * @param {object} menu - the menu.
   * @param {object} inspection - the preflight's result.
   * @param {string} dir - the plan directory.
   * @returns {Promise<string>} the output lines.
   * @throws {DispatchFailure} exit `2` when the choice is not offered.
   */
  async #perform(choice, menu, inspection, dir) {
    if (!menu.choices.includes(choice)) {
      throw this.#rejected(`--${choice} does not apply: the plan is stale for a ${menu.kind} change`);
    }

    const lines = PlanRecovery.#choiceLines(menu, choice);

    if (choice === 'restamp') {
      lines.push(...(await this.#restamp(inspection.plan.revision, dir)));
    } else if (choice === 'replan') {
      lines.push(...(await this.#replan(dir)));
    }

    return PlanRecovery.#render(lines);
  }

  /**
   * Rewrite every stamp in the plan's top-level `*.md` files with the
   * current revision, then check the plan no longer drifts.
   * @param {string} revision - the current revision, from `SpecDrift#check`.
   * @param {string} dir - the plan directory.
   * @returns {Promise<Array<[string, string]>>} the `RESTAMPED=` and `REVISION=` pairs.
   * @throws {Error} when the plan still drifts afterwards.
   */
  async #restamp(revision, dir) {
    const absolute = this.#absolute(dir);
    const entries = await readdir(absolute, { withFileTypes: true });
    const names = entries.filter((entry) => entry.isFile() && entry.name.endsWith('.md')).map(({ name }) => name).sort();
    const restamped = [];

    for (const name of names) {
      const file = path.join(absolute, name);
      const content = await readFile(file, 'utf8');
      const updated = content.replace(STAMP_PATTERN, `Spec revision: \`${revision}\``);

      if (updated !== content) {
        await writeFile(file, updated);
        restamped.push(['RESTAMPED', path.posix.join(dir, name)]);
      }
    }

    const { drift } = await this._drift.check(dir);

    if (drift !== 'none') {
      throw new Error(`the plan in ${dir} still drifts after re-stamping (${drift})`);
    }

    return [...restamped, ['REVISION', revision]];
  }

  /**
   * Remove everything inside the plan directory, keeping the directory.
   * @param {string} dir - the plan directory.
   * @returns {Promise<Array<[string, string]>>} the `REMOVED=` pair.
   */
  async #replan(dir) {
    const absolute = this.#absolute(dir);

    for (const name of await readdir(absolute)) {
      await rm(path.join(absolute, name), { recursive: true, force: true });
    }

    return [['REMOVED', dir]];
  }

  /**
   * The spec diff since the plan's last commit.
   * @param {object} inspection - the preflight's result.
   * @param {string} dir - the plan directory.
   * @returns {Promise<string>} the raw `git diff` text, or the no-baseline line.
   */
  async #diff(inspection, dir) {
    const baseline = (await this.#git('log', '-1', '--format=%H', '--', dir)).trim();

    if (!baseline) {
      return NO_BASELINE;
    }

    const files = await this.#diffFiles(inspection);

    if (files.length === 0) {
      return '';
    }

    return this.#git('diff', '--no-color', '--no-ext-diff', baseline, '--', ...files);
  }

  /**
   * The files the diff covers: the issue's current hub and its parts, plus
   * the plan's hub when it differs and still exists.
   * @param {object} inspection - the preflight's result.
   * @param {object} inspection.result - the resolver's result for the issue.
   * @param {object} inspection.plan - the plan's check.
   * @returns {Promise<string[]>} the repo-relative paths.
   */
  async #diffFiles({ result, plan }) {
    const files = result.state === 'ready' ? [result.hub, ...result.parts] : [];

    if (plan.hub && !files.includes(plan.hub) && await this.#exists(plan.hub)) {
      files.push(plan.hub);
    }

    return files;
  }

  /**
   * Whether a repo-relative file exists.
   * @param {string} file - the path.
   * @returns {Promise<boolean>} whether it exists.
   */
  async #exists(file) {
    try {
      await stat(this.#absolute(file));

      return true;
    } catch {
      return false;
    }
  }

  /**
   * Run git in the target repo.
   * @param {...string} args - the git arguments.
   * @returns {Promise<string>} its stdout.
   */
  async #git(...args) {
    const { stdout } = await this._execFileAsync(
      'git', ['-C', this._repoContext.repoPath, ...args], { maxBuffer: MAX_BUFFER }
    );

    return String(stdout);
  }

  /**
   * Show the messages, the diff and the numbered menu on the TTY.
   * @param {object} menu - the menu.
   * @param {string} diff - the raw diff.
   * @returns {void}
   */
  #show(menu, diff) {
    const messages = menu.messages.map((message) => PlanRecoveryMenu.clean(message));
    const block = diff === '' ? 'No spec diff since the plan was committed.\n' : PlanRecoveryMenu.cleanBlock(diff);
    const options = menu.choices.map((choice, index) => `  ${index + 1}) ${PlanRecoveryMenu.label(choice)}`);

    this.#write(`\n${messages.join('\n')}\n\n${block}${block.endsWith('\n') ? '' : '\n'}\n${options.join('\n')}\n`);
  }

  /**
   * Ask for the choice. A closed or failing terminal is a dismissal.
   * @param {(answer: string) => (string|undefined)} parse - maps an answer to
   *   a choice, or `undefined` to re-ask.
   * @returns {(string|null)} the choice, or `null` on a dismissal.
   */
  #ask(parse) {
    try {
      return this._tty.ask('Choose an option: ', parse);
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
      // The terminal is gone; the read reports the dismissal.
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
   * @param {string} planDir - the plan directory.
   * @param {string[]} flags - the flags.
   * @returns {{dir: string, action: (string|null)}} the plan directory,
   *   without trailing slashes, and the action flag's action.
   * @throws {Error} on a usage error.
   */
  #parse(issueId, planDir, flags) {
    if (!ID_PATTERN.test(issueId ?? '') || !planDir || planDir.startsWith('-') || flags.length > 1) {
      throw new Error(USAGE);
    }

    if (flags.length === 1 && !ACTIONS[flags[0]]) {
      throw new Error(`unknown argument '${flags[0]}'\n${USAGE}`);
    }

    const dir = planDir.replace(/\/+$/, '');
    const relative = path.relative(this._repoContext.repoPath, this.#absolute(dir));

    if (path.isAbsolute(dir) || relative === '' || relative === '..' || relative.startsWith(`..${path.sep}`)) {
      throw new Error(`the plan directory must be a repo-relative path inside the repository: ${planDir}`);
    }

    return { dir, action: ACTIONS[flags[0]] ?? null };
  }

  /**
   * The absolute path of a repo-relative path.
   * @param {string} file - the path.
   * @returns {string} the absolute path.
   */
  #absolute(file) {
    return path.resolve(this._repoContext.repoPath, file);
  }

  /**
   * The exit-`2` failure, with its reason on stderr.
   * @param {string} reason - why the action flag was rejected.
   * @returns {DispatchFailure} the failure.
   */
  #rejected(reason) {
    this._stderr.write(`arcanum: ${reason}\n`);

    return new DispatchFailure(PlanRecovery.#render([['REJECTED', reason]]), EXIT_REJECTED);
  }

  /**
   * The lines of a choice that was made.
   * @param {object} menu - the menu.
   * @param {string} choice - the choice.
   * @returns {Array<[string, string]>} the pairs.
   */
  static #choiceLines(menu, choice) {
    return [['STALE', 'true'], ['KIND', menu.kind], ['CHOICE', choice]];
  }

  /**
   * The exit-`4` block.
   * @param {object} menu - the menu the TTY would have shown.
   * @returns {Array<[string, string]>} the pairs.
   */
  static #fallbackLines(menu) {
    return [
      ['STALE', 'true'],
      ['KIND', menu.kind],
      ['FALLBACK', 'chat'],
      ...menu.messages.map((message) => ['MESSAGE', message]),
      ...menu.choices.map((choice) => ['OPTION', choice])
    ];
  }

  /**
   * Turn pairs into `KEY=value` lines with every value made safe.
   * @param {Array<[string, string]>} lines - the pairs.
   * @returns {string} the stdout text.
   */
  static #render(lines) {
    return lines.map(([key, value]) => `${key}=${PlanRecoveryMenu.clean(value)}\n`).join('');
  }
}

export default PlanRecovery;
