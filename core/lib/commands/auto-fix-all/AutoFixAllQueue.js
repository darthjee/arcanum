import BlockedEntryCheck from '../../utils/queue/BlockedEntryCheck.js';
import BlockerReport from '../../utils/issue/BlockerReport.js';
import DispatchFailure from '../../utils/errors/DispatchFailure.js';
import IssueTagger from '../../utils/issue/IssueTagger.js';
import Lock from '../../../../shared/lib/file/Lock.js';
import QueueStore from '../../utils/queue/QueueStore.js';
import RepoContextFactory from '../../context/RepoContextFactory.js';

const DEFAULT_POLL_INTERVAL_MS = 5000;

/** `auto-fix-all.queue.blocked_policy`'s fallback, checked against keys.json by the defaults drift spec. */
export const DEFAULT_BLOCKED_POLICY = 'refuse';

/**
 * Sleep for `ms` milliseconds, overridable for tests — same
 * injectable-sleep precedent as `Lock.js`'s `sleepMs` option and
 * `AutoFixAllWaitCi.js`'s `sleepFn`/`pollIntervalMs` options.
 * @param {number} ms - how long to sleep, in milliseconds.
 * @returns {Promise<void>} resolves once the wait has elapsed.
 */
function defaultSleep(ms) {
  return new Promise((resolve) => {
    setTimeout(resolve, ms);
  });
}

/**
 * Native equivalent of `auto-fix-all/scripts/queue_<subcommand>_shell.sh`
 * (split from the former single `queue.sh`): queue management for
 * auto-fix-all, with one method per subcommand (`save`, `next`,
 * `waitNext`, `push`, `pop`, `empty`, `list`). State is a JSON array in
 * `.claude/state/auto-fix-all-queue.json`; `push`/`pop` are
 * lock-guarded (`.claude/state/auto-fix-all-queue.lock`, via
 * `shared/lib/file/Lock.js`) against concurrent mutation. `save`/`push` also
 * best-effort tag-mutate the affected GitHub issues (`enqueued` added,
 * `ready_for_work`/`needs_input` removed) — see
 * docs/agents/plans/264-migrate-auto-fix-all-queue-entrypoint-save-next-wait-next-push-pop-empty-list-to-native-node-js/node.md.
 * The queue file's I/O is delegated to `QueueStore`, and the label
 * mutation is delegated to `IssueTagger` — this class keeps owning the
 * lock acquire → read → write → release sequence itself, since that
 * transaction spans two `QueueStore` calls. See
 * docs/agents/plans/253-refactor-autofixallqueue/node.md and
 * docs/agents/plans/323-review-should-autofixallqueue-take-a-constructor-injected-repocontext/node.md.
 */
class AutoFixAllQueue {
  /**
   * @param {import('../context/RepoContext.js').default} repoContext -
   *   the target repo's context (provides `repoPath` plus the low-level
   *   `origin`/`githubToken` wiring the per-call bundle is built off via
   *   `buildFromContext`). Every method resolves the queue file under
   *   `repoContext.repoPath`.
   * @param {object} [deps] - injectable collaborators, for testing.
   * @param {Lock} [deps.lock] - the lock/mutate/release helper used to
   *   guard `push`/`pop`.
   * @param {QueueStore} [deps.queueStore] - the queue file's I/O
   *   delegate. Defaults to a `QueueStore` constructed with the injected
   *   `repoContext`, so its calls need no per-call `repoPath`.
   * @param {RepoContextFactory} [deps.repoContextFactory] - wraps the
   *   injected `RepoContext` into a per-call bundle (context plus
   *   context-bound clients) via `buildFromContext` — see `#_issueTagger`.
   *   Only its `execFileAsync`/`fetchFn`/`timeoutMs` knobs are consulted
   *   on this path; callers that need to stub the REST transport pass a
   *   pre-built `repoContextFactory`.
   * @param {Function} [deps.issueTaggerFactory] - builds an
   *   `IssueTagger` (the best-effort GitHub label-mutation delegate used
   *   by `save`/`push`) from a per-call `RepoContext` bundle — see
   *   `#_issueTagger`. A factory, not a pre-built instance, since the
   *   context-bound `IssueTagger` is rebuilt per call. Defaults to an
   *   `IssueTagger` built from the bundle's `context` and `issueClient`.
   * @param {Function} [deps.blockerReaderFactory] - builds, from a
   *   per-call `RepoContext` bundle, the object whose `read(id)` yields
   *   `{ ok: true, blockers }` (the `BlockerReport.fromApi` entries of
   *   the id's GitHub "blocked by" dependencies) or `{ ok: false }` on a
   *   failed fetch. Defaults to one built on the bundle's `issueClient`.
   * @param {Function} [deps.policyReader] - yields the
   *   `auto-fix-all.queue.blocked_policy` value (`'refuse'` | `'warn'`,
   *   defaulting to `'refuse'`). Defaults to a read through the
   *   injected `RepoContext`'s config chain.
   * @param {number} [deps.pollIntervalMs] - `waitNext`'s poll interval,
   *   overridable for tests (defaults to the shell script's real 5s
   *   `sleep 5`).
   * @param {Function} [deps.sleepFn] - `waitNext`'s poll-loop sleep
   *   implementation, overridable for tests (defaults to a real
   *   `setTimeout`-based sleep).
   */
  constructor(repoContext, {
    lock = new Lock(),
    queueStore,
    repoContextFactory = new RepoContextFactory(),
    issueTaggerFactory = (bundle) => new IssueTagger({
      context: bundle.context,
      issueClient: bundle.issueClient
    }),
    blockerReaderFactory = AutoFixAllQueue.#defaultBlockerReader,
    policyReader = () => AutoFixAllQueue.#readPolicy(repoContext),
    pollIntervalMs = DEFAULT_POLL_INTERVAL_MS,
    sleepFn = defaultSleep
  } = {}) {
    this._repoContext = repoContext;
    this._lock = lock;
    this._queueStore = queueStore ?? new QueueStore(this._repoContext);
    this._repoContextFactory = repoContextFactory;
    this._issueTaggerFactory = issueTaggerFactory;
    this._blockerReaderFactory = blockerReaderFactory;
    this._policyReader = policyReader;
    this._pollIntervalMs = pollIntervalMs;
    this._sleep = sleepFn;
  }

  /**
   * Native implementation of `queue_save_shell.sh`: overwrites the
   * queue with the given ids, then best-effort tags the affected
   * issues as enqueued. Not lock-guarded (matches today's `save`).
   * Writes directly to `process.stdout` (rather than returning a
   * string) because `_mark_enqueued`'s own per-tag stdout lines
   * (`tag_mutate_add_label`/`tag_mutate_remove_label`'s "already
   * present"/"Added tag"/etc. output) are interleaved with — and always
   * come after — the `Queue saved: ...` confirmation line; the whole
   * sequence must land on stdout in that exact order, including when a
   * later step throws (`dispatch()` only prints a returned string on
   * success, never partial output from a rejected promise).
   * @param {...string} ids - the ids to save, in order.
   * @returns {Promise<void>} resolves once the queue is written and the
   *   best-effort label mutation has finished.
   * @throws {Error} `Error: save requires at least one ID` when no ids
   *   are given.
   * @throws {DispatchFailure} with an empty stdout payload and exit
   *   code 1 when the repo's origin/GitHub token can't be resolved —
   *   see `IssueTagger#markEnqueued`'s doc comment.
   */
  async save(...ids) {
    if (ids.length === 0) {
      throw new Error('Error: save requires at least one ID');
    }

    const { policy, fetched } = await this._prefetch(ids);
    const check = BlockedEntryCheck.evaluate({ ids, fetched, queued: [], policy });

    if (check.accepted.length > 0) {
      await this._queueStore.write(check.accepted.map((id) => ({ id })));
    }

    this._report(check, 'Queue saved');

    await this._markEnqueued(check.accepted);
  }

  /**
   * Reads the policy and fetches every id's blockers — done before any
   * lock is taken, so a slow GitHub call never holds the queue lock.
   * @param {string[]} ids - the ids being entered, in order.
   * @returns {Promise<{policy: string, fetched: Map<string, object>}>}
   *   the policy and each id's fetch result.
   */
  async _prefetch(ids) {
    const policy = await this._policyReader();
    const fetched = await this._fetchBlockers(ids);

    return { policy, fetched };
  }

  /**
   * @param {string[]} ids - the ids to fetch blockers of.
   * @returns {Promise<Map<string, {ok: boolean, blockers?: object[]}>>}
   *   each id's blockers, or a failed fetch.
   */
  async _fetchBlockers(ids) {
    const reader = this._blockerReaderFactory(
      this._repoContextFactory.buildFromContext(this._repoContext)
    );
    const fetched = new Map();

    for (const id of ids) {
      fetched.set(id, await reader.read(id));
    }

    return fetched;
  }

  /**
   * Prints the entry check's messages, then its summary line.
   * @param {{accepted: string[], messages: string[]}} check - the
   *   entry check's outcome.
   * @param {string} label - `Pushed` or `Queue saved`.
   */
  _report({ accepted, messages }, label) {
    for (const message of messages) {
      process.stdout.write(`${message}\n`);
    }

    process.stdout.write(`${label}: ${accepted.join(' ')}\n`);
  }

  /**
   * Best-effort tags the written ids as enqueued; a no-op when none were
   * written.
   * @param {string[]} accepted - the ids actually written.
   * @returns {Promise<void>} resolves once tagged.
   */
  async _markEnqueued(accepted) {
    if (accepted.length > 0) {
      await this._issueTagger().markEnqueued(accepted);
    }
  }

  /**
   * @param {{issueClient: object, context: object}} bundle - the
   *   per-call `RepoContext` bundle.
   * @returns {{read: Function}} the default blocker reader.
   */
  static #defaultBlockerReader(bundle) {
    return {
      async read(id) {
        try {
          const { repo } = await bundle.context.resolveWithRef();
          const blockers = await bundle.issueClient.getBlockedBy(id);

          if (!Array.isArray(blockers)) {
            return { ok: false };
          }

          return { ok: true, blockers: BlockerReport.fromApi(blockers, repo) };
        } catch {
          return { ok: false };
        }
      }
    };
  }

  /**
   * @param {object} repoContext - the target repo's context.
   * @returns {Promise<string>} `warn` only when configured so; every
   *   other value, or none, is `refuse`.
   */
  static async #readPolicy(repoContext) {
    const value = await repoContext.readConfig('auto-fix-all', 'queue.blocked_policy');

    return value === 'warn' ? 'warn' : DEFAULT_BLOCKED_POLICY;
  }

  /**
   * Build a per-call `IssueTagger` by handing the `issueTaggerFactory` a
   * `RepoContextFactory` bundle wrapping the injected `RepoContext` (it
   * reads `.context`/`.issueClient` off it) — mirroring
   * `AutoFixAllGithub#_issueTagger`. The bundle is cheap, zero-I/O
   * construction and doesn't resolve `origin`/`token` — the actual
   * resolution only happens once `#markEnqueued` is called — so building
   * it per call has no meaningful cost and doesn't change when a
   * resolution failure can occur.
   * @returns {IssueTagger} the per-call `IssueTagger` delegate.
   */
  _issueTagger() {
    return this._issueTaggerFactory(
      this._repoContextFactory.buildFromContext(this._repoContext)
    );
  }

  /**
   * Native implementation of `queue_next_shell.sh`: prints the first
   * entry's id without removing it. Not lock-guarded (read-only).
   * @returns {Promise<string>} `<id>\n`, or `\n` (empty id) when the
   *   queue is empty/absent.
   */
  async next() {
    const queue = await this._queueStore.read();
    const id = queue.length > 0 ? queue[0].id : '';

    return `${id}\n`;
  }

  /**
   * Native implementation of `queue_wait_next_shell.sh`: like `next`,
   * but if the queue is empty, polls every `pollIntervalMs` (instead of
   * returning empty) until it isn't.
   * @returns {Promise<string>} `<id>\n`, once the queue is non-empty.
   */
  async waitNext() {
    let queue = await this._queueStore.read();

    while (queue.length === 0) {
      await this._sleep(this._pollIntervalMs);
      queue = await this._queueStore.read();
    }

    return `${queue[0].id}\n`;
  }

  /**
   * Native implementation of `queue_push_shell.sh`: lock-guarded append
   * of the given ids to the end of the queue, then best-effort tags the
   * affected issues as enqueued. Writes directly to `process.stdout` —
   * see `#save`'s doc comment for why.
   * @param {...string} ids - the ids to push, in order.
   * @returns {Promise<void>} resolves once the queue is written and the
   *   best-effort label mutation has finished.
   * @throws {Error} `Error: push requires at least one ID` when no ids
   *   are given.
   * @throws {DispatchFailure} with an empty stdout payload and exit
   *   code 1 when the repo's origin/GitHub token can't be resolved —
   *   see `IssueTagger#markEnqueued`'s doc comment.
   */
  async push(...ids) {
    if (ids.length === 0) {
      throw new Error('Error: push requires at least one ID');
    }

    const { policy, fetched } = await this._prefetch(ids);
    const lockFile = this._queueStore.lockFile();
    let check;

    await this._lock.acquire(lockFile);

    try {
      const queue = await this._queueStore.read();

      check = BlockedEntryCheck.evaluate({
        ids, fetched, queued: queue.map((entry) => entry.id), policy
      });

      if (check.accepted.length > 0) {
        await this._queueStore.write([...queue, ...check.accepted.map((id) => ({ id }))]);
      }
    } finally {
      await this._lock.release(lockFile);
    }

    this._report(check, 'Pushed');

    await this._markEnqueued(check.accepted);
  }

  /**
   * Native implementation of `queue_pop_shell.sh`: lock-guarded removal
   * of the first entry (marks the current issue as done). No stdout.
   * @returns {Promise<void>} resolves once the entry is removed.
   */
  async pop() {
    const lockFile = this._queueStore.lockFile();

    await this._lock.acquire(lockFile);

    try {
      const queue = await this._queueStore.read();

      await this._queueStore.write(queue.slice(1));
    } finally {
      await this._lock.release(lockFile);
    }
  }

  /**
   * Native implementation of `queue_empty_shell.sh`.
   * @returns {Promise<void>} resolves (no stdout) when the queue has
   *   zero entries.
   * @throws {DispatchFailure} with an empty stdout payload and exit
   *   code 1 when the queue has one or more entries.
   */
  async empty() {
    const queue = await this._queueStore.read();

    if (queue.length === 0) {
      return;
    }

    throw new DispatchFailure('', 1);
  }

  /**
   * Native implementation of `queue_list_shell.sh`: prints every
   * remaining id, one per line.
   * @returns {Promise<string>} `<id>\n<id>\n...` for a non-empty queue,
   *   or `(empty)\n` when the queue has zero entries.
   */
  async list() {
    const queue = await this._queueStore.read();

    if (queue.length === 0) {
      return '(empty)\n';
    }

    return `${queue.map((entry) => entry.id).join('\n')}\n`;
  }
}

export default AutoFixAllQueue;
