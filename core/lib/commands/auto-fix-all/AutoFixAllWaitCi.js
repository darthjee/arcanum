import PrChecker from '../../services/PrChecker.js';
import PrOperations from '../../utils/github/PrOperations.js';
import RepoConfig from '../../../../shared/lib/config/RepoConfig.js';
import RepoContextFactory from '../../context/RepoContextFactory.js';

const DEFAULT_TIMEOUT_MS = 30000;
const DEFAULT_POLL_INTERVAL_MS = 5000;
const DEFAULT_DEADLINE_SECONDS = 540;
const MS_PER_SECOND = 1000;
const MS_PER_MINUTE = 60000;
const USAGE = 'Usage: wait_ci.sh <repo_path>';

/**
 * Sleep for `ms` milliseconds, overridable for tests, mirroring the
 * injectable-sleep precedent already established by `Lock.js`'s
 * `sleepMs` option and `SpawnIssue.js`'s `sleepFn` dependency.
 * @param {number} ms - how long to sleep, in milliseconds.
 * @returns {Promise<void>} resolves once the wait has elapsed.
 */
function defaultSleep(ms) {
  return new Promise((resolve) => {
    setTimeout(resolve, ms);
  });
}

/**
 * The per-call deadline taken from `ARCANUM_WAIT_CI_DEADLINE_SECONDS`.
 * @param {object} [env] - the environment to read.
 * @returns {number} the deadline in milliseconds; 540s when the variable
 *   is unset or not a non-negative integer. `0` is valid.
 */
function defaultDeadlineMs(env = process.env) {
  const value = env.ARCANUM_WAIT_CI_DEADLINE_SECONDS;
  const seconds = /^\d+$/.test(value ?? '') ? Number(value) : DEFAULT_DEADLINE_SECONDS;

  return seconds * MS_PER_SECOND;
}

/**
 * Native equivalent of `auto-fix-all/scripts/wait_ci_shell.sh`: waits,
 * up to a per-call deadline, for the CI check-runs on the current
 * branch's PR head commit, printing `passed`, `failed`, `stuck`,
 * `timeout` (each of the last three possibly followed by check-run
 * names) or `pending` to stdout. A thin entrypoint orchestrator — PR-number
 * resolution and the poll-once decision tree are delegated to a
 * per-call `PrOperations`/`PrChecker` pair built off a
 * `RepoContextFactory` bundle (mirroring `AutoFixAllGithub`), since
 * `repoPath` isn't known until `run(repoPath)` is called. See
 * docs/agents/plans/262-migrate-auto-fix-all-wait-ci-entrypoint-to-native-node-js/node.md
 * and docs/agents/plans/300-refactor-autofixallwaitci/node.md.
 */
class AutoFixAllWaitCi {
  /**
   * @param {import('../context/RepoContext.js').default} repoContext -
   *   the target repo's context (provides `repoPath` plus the low-level
   *   `origin`/`githubToken`/`issueStateService`/`configChain` wiring
   *   the per-call bundle is built off).
   * @param {object} [deps] - injectable collaborators, for testing.
   * @param {RepoContextFactory} [deps.repoContextFactory] - wraps the
   *   injected `RepoContext` into a per-call bundle (context plus
   *   context-bound clients) via `buildFromContext` — see
   *   `#_prOperations`. Only its `execFileAsync`/`fetchFn`/`timeoutMs`
   *   knobs are consulted on this path.
   * @param {RepoConfig} [deps.repoConfig] - per-repo config reader,
   *   bound to `repoContext` by default.
   * @param {number} [deps.pollIntervalMs] - the wait between poll
   *   attempts, overridable for tests (defaults to the shell script's
   *   real 5s `sleep 5`).
   * @param {Function} [deps.sleepFn] - the poll-loop sleep
   *   implementation, overridable for tests (defaults to a real
   *   `setTimeout`-based sleep).
   * @param {Function} [deps.nowFn] - the current epoch time in
   *   milliseconds, overridable for tests (`Date.now` by default).
   * @param {number} [deps.deadlineMs] - how long one call may keep
   *   polling, in milliseconds (`ARCANUM_WAIT_CI_DEADLINE_SECONDS`, or
   *   540s when unset or invalid).
   */
  constructor(repoContext, {
    repoContextFactory = new RepoContextFactory({ timeoutMs: DEFAULT_TIMEOUT_MS }),
    repoConfig,
    pollIntervalMs = DEFAULT_POLL_INTERVAL_MS,
    sleepFn = defaultSleep,
    nowFn = Date.now,
    deadlineMs = defaultDeadlineMs()
  } = {}) {
    this._repoContext = repoContext;
    this._repoContextFactory = repoContextFactory;
    this._repoConfig = repoConfig ?? new RepoConfig(this._repoContext);
    this._pollIntervalMs = pollIntervalMs;
    this._sleep = sleepFn;
    this._now = nowFn;
    this._deadlineMs = deadlineMs;
  }

  /**
   * Native implementation of the `auto-fix-all-wait-ci` migrated
   * entrypoint — byte-identical stdout/exit-code counterpart to
   * `wait_ci_shell.sh`. Polls (every `pollIntervalMs`) the check-runs on
   * the current branch's PR head commit until an outcome is decided or
   * the per-call deadline elapses. At least one poll always happens.
   * @returns {Promise<string>} `passed\n`; `failed\n<name>\n...`
   *   (failed/cancelled/timed-out check-runs); `stuck\n<name>\n...`
   *   (action_required/stale check-runs); `timeout\n<name>\n...` (CI
   *   pending beyond the configured cap, listing the uncompleted
   *   check-runs, if any); or `pending\n` when this call's deadline
   *   elapsed undecided and the caller should call again.
   * @throws {Error} `Error: no pull request found for the current
   *   branch on <repo>` when the current branch has no open pull
   *   request.
   */
  async run() {
    const repoPath = this._repoContext.repoPath;

    if (!repoPath) {
      throw new Error(USAGE);
    }

    const ignoredPatterns = await this._repoConfig.getIgnoredCheckPatterns();
    const prNumber = Number((await this._prOperations().prNumber()).trim());
    const capMs = (await this._repoConfig.getCiTimeoutMinutes()) * MS_PER_MINUTE;
    const ciConfigured = await this._repoConfig.getCiConfigured();

    return this._poll(prNumber, ignoredPatterns, capMs, ciConfigured);
  }

  /**
   * Poll until an outcome is decided or the per-call deadline elapses.
   * @param {number} prNumber - the pull request number.
   * @param {Array} ignoredPatterns - the ignored check-run patterns.
   * @param {number} capMs - the overall pending cap, in milliseconds.
   * @param {boolean} ciConfigured - whether the target repo has CI set up
   *   at all — see `PrChecker#pollOnce`'s `ciConfigured` option.
   * @returns {Promise<string>} the decided output, or `pending\n`.
   */
  async _poll(prNumber, ignoredPatterns, capMs, ciConfigured) {
    const prChecker = this._prChecker();
    const start = this._now();

    for (;;) {
      const outcome = await prChecker.pollOnce(prNumber, ignoredPatterns, { capMs, nowFn: this._now, ciConfigured });

      if (outcome !== null) {
        return outcome;
      }

      if (this._now() - start >= this._deadlineMs) {
        return 'pending\n';
      }

      await this._sleep(this._pollIntervalMs);
    }
  }

  /**
   * Build a per-call `PrOperations` by wrapping the injected
   * `RepoContext` into a `RepoContextFactory` bundle (its `context` plus
   * a context-bound `gitClient`/`gitBranch`/`git`/`githubClient` — the
   * extra `issueClient` key is ignored by `PrOperations`). The bundle is
   * cheap, zero-I/O construction, so building it per call has no
   * meaningful cost.
   * @returns {PrOperations} the per-call `PrOperations` facade.
   */
  _prOperations() {
    return new PrOperations(this._repoContextFactory.buildFromContext(this._repoContext));
  }

  /**
   * Build a per-call `PrChecker`, wrapping a fresh `_prOperations()` —
   * mirrors `_prOperations`'s own per-call construction, since a
   * context-bound `PrChecker` can't be a constructor-level shared
   * singleton.
   * @returns {PrChecker} the per-call `PrChecker` delegate.
   */
  _prChecker() {
    return new PrChecker({ prOperations: this._prOperations() });
  }
}

export default AutoFixAllWaitCi;
