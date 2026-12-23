import SafeFetcher from '../utils/safe/SafeFetcher.js';

const FAILURE_CONCLUSIONS = new Set(['failure', 'cancelled', 'timed_out']);
const STUCK_CONCLUSIONS = new Set(['action_required', 'stale']);
const PASSING_CONCLUSIONS = new Set(['success', 'neutral', 'skipped']);

/**
 * One poll attempt's decision tree — extracted from
 * `AutoFixAllWaitCi#_pollOnce`/`#_isIgnored` — given a `PrOperations`
 * (and/or its `GitHubClient`) collaborator, resolves the target pull
 * request's current head commit and its check-runs, filters out ignored
 * check-runs, then decides `passed`/`failed`/`stuck`/`timeout`/undecided
 * (`null`). The per-call deadline is not its concern — that loop lives in
 * `AutoFixAllWaitCi#run`. When the target repo has no CI configured
 * (`ciConfigured: false`) and no check-run was ever registered, `passed`
 * is decided immediately, bypassing the cap — see `#pollOnce`.
 * Mirrors `PrOperations`/`IssueStateService`'s constructor-injection DI
 * convention.
 */
class PrChecker {
  /**
   * @param {object} deps - the checker's collaborators.
   * @param {import('../utils/github/PrOperations.js').default} deps.prOperations -
   *   the per-call, context-bound `PrOperations` facade (required — no
   *   default, always built per-call by
   *   `AutoFixAllWaitCi#_prChecker(repoPath)`, the same reason
   *   `PrOperations` itself takes a required `context`).
   * @param {SafeFetcher} [deps.safeFetcher] - swallow-and-retry wrapper
   *   around each REST call.
   */
  constructor({ prOperations, safeFetcher = new SafeFetcher() } = {}) {
    this._prOperations = prOperations;
    this._safeFetcher = safeFetcher;
  }

  /**
   * One poll attempt: fetch the PR's current head commit, fetch that
   * commit's check-runs, filter out ignored ones, then apply the shell
   * script's exact decision tree, in this order: no check-runs at all
   * (`timeout` once the head commit is older than the cap), `failed`,
   * `stuck`, `passed`, `timeout`. Transient fetch/API errors (the commit
   * date lookup included, and a malformed ignored-pattern regex,
   * mirroring the shell's own `jq test()` failure) are swallowed here,
   * returning `null` so the caller retries — matching
   * `wait_ci_shell.sh`'s handling of the same failures.
   * @param {number|string} prNumber - the pull request number.
   * @param {Array} ignoredPatterns - case-insensitive regex strings;
   *   check-runs whose name matches any of them are excluded entirely.
   * @param {object} [timing] - the overall cap's inputs.
   * @param {number} [timing.capMs] - how long CI may stay pending before
   *   `timeout` is reported, in milliseconds (unbounded by default).
   * @param {Function} [timing.nowFn] - the current epoch time in
   *   milliseconds (`Date.now` by default).
   * @param {boolean} [timing.ciConfigured] - whether the target repo has
   *   CI set up at all (`true` by default). When `false` and the head
   *   commit's filtered check-runs are empty, `passed` is reported
   *   immediately, without fetching the commit date or waiting on the
   *   cap — a repo with no CI configured would otherwise never produce
   *   any check-run and the poll would hang until `timeout`.
   * @returns {Promise<string|null>} the final `passed`/`failed`/`stuck`/
   *   `timeout` output once decided, or `null` to keep polling.
   */
  async pollOnce(prNumber, ignoredPatterns, { capMs = Infinity, nowFn = Date.now, ciConfigured = true } = {}) {
    const sha = await this._safeFetcher.run(() => this._prOperations.headSha(prNumber));

    if (sha === null) {
      return null;
    }

    const checkRuns = await this._safeFetcher.run(() => this._prOperations.checkRuns(sha));

    if (checkRuns === null) {
      return null;
    }

    let filtered;

    try {
      filtered = checkRuns.filter((run) => !this._isIgnored(run.name, ignoredPatterns));
    } catch {
      return null;
    }

    if (filtered.length === 0) {
      if (!ciConfigured) {
        return this._outcome('passed');
      }

      const committedAt = await this._commitTime(sha);

      return this._exceedsCap(committedAt, { capMs, nowFn }) ? this._outcome('timeout') : null;
    }

    return this._classify(filtered, sha, { capMs, nowFn });
  }

  /**
   * @param {Array} runs - the non-ignored check-runs (at least one).
   * @param {string} sha - the head commit they belong to.
   * @param {{capMs: number, nowFn: Function}} timing - the cap's inputs.
   * @returns {Promise<string|null>} the decided output, or `null`.
   */
  async _classify(runs, sha, timing) {
    const failedRuns = this._completedWith(runs, FAILURE_CONCLUSIONS);

    if (failedRuns.length > 0) {
      return this._outcome('failed', failedRuns);
    }

    const stuckRuns = this._completedWith(runs, STUCK_CONCLUSIONS);

    if (stuckRuns.length > 0) {
      return this._outcome('stuck', stuckRuns);
    }

    if (this._completedWith(runs, PASSING_CONCLUSIONS).length === runs.length) {
      return this._outcome('passed');
    }

    const since = this._earliestStart(runs) ?? await this._commitTime(sha);

    if (!this._exceedsCap(since, timing)) {
      return null;
    }

    return this._outcome('timeout', runs.filter((run) => run.status !== 'completed'));
  }

  /**
   * @param {Array} runs - check-runs.
   * @param {Set<string>} conclusions - the conclusions to select.
   * @returns {Array} the completed runs concluding in one of `conclusions`.
   */
  _completedWith(runs, conclusions) {
    return runs.filter((run) => run.status === 'completed' && conclusions.has(run.conclusion));
  }

  /**
   * @param {string} status - the outcome's first line.
   * @param {Array} [runs] - the check-runs whose names follow it.
   * @returns {string} the newline-terminated output.
   */
  _outcome(status, runs = []) {
    return [status, ...runs.map((run) => run.name)].map((line) => `${line}\n`).join('');
  }

  /**
   * @param {Array} runs - check-runs.
   * @returns {number|null} the earliest `started_at` among those having
   *   one, in epoch milliseconds, or `null` when none does.
   */
  _earliestStart(runs) {
    const starts = runs.filter((run) => run.started_at).map((run) => Date.parse(run.started_at));

    return starts.length > 0 ? Math.min(...starts) : null;
  }

  /**
   * @param {string} sha - the commit sha.
   * @returns {Promise<number|null>} the commit's committer date in epoch
   *   milliseconds, or `null` when it could not be fetched.
   */
  async _commitTime(sha) {
    const date = await this._safeFetcher.run(() => this._prOperations.commitDate(sha));

    return date === null ? null : Date.parse(date);
  }

  /**
   * @param {number|null} since - the start of the wait, in epoch
   *   milliseconds.
   * @param {{capMs: number, nowFn: Function}} timing - the cap's inputs.
   * @returns {boolean} whether more than `capMs` has elapsed since
   *   `since`; `false` when `since` is unknown.
   */
  _exceedsCap(since, { capMs, nowFn }) {
    return since !== null && nowFn() - since > capMs;
  }

  /**
   * @param {string} name - a check-run's name.
   * @param {Array} patterns - case-insensitive regex strings.
   * @returns {boolean} whether `name` matches any pattern in `patterns`.
   */
  _isIgnored(name, patterns) {
    return patterns.some((pattern) => new RegExp(pattern, 'i').test(name));
  }
}

export default PrChecker;
