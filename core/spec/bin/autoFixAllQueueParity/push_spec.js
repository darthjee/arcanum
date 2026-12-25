import { NON_ZERO, itMatchesShellForQueueOp } from '../../support/sharedExamples/queueParitySharedExamples.js';

const LABELS_ENV = {
  FAKE_GH_ISSUE_LABELS: 'Ready for Work',
  FAKE_FETCH_ISSUE_LABELS: 'Ready for Work'
};

const REPO = 'darthjee/arcanum-queue-fixture';

/**
 * @param {number} number - the blocker's issue number.
 * @param {object} [opts] - options.
 * @param {string} [opts.state] - `open` (default) or `closed`.
 * @param {string|null} [opts.reason] - the blocker's `state_reason`.
 * @param {string} [opts.repo] - the blocker's `repository.full_name`.
 * @returns {object} a `dependencies/blocked_by` issue object.
 */
const blocker = (number, { state = 'open', reason = null, repo = REPO } = {}) => ({
  number, state, state_reason: reason, repository: { full_name: repo }
});

/**
 * @param {object} map - issue id to its blockers.
 * @returns {object} the env both sides read the blockers from.
 */
const blockedBy = (map) => ({ ...LABELS_ENV, FAKE_FETCH_BLOCKED_BY: JSON.stringify(map) });

/**
 * @param {string} id - the issue id.
 * @returns {string} the best-effort tag lines printed for a written id.
 */
const tagLines = (id) =>
  `Added tag 'enqueued' to issue #${id} on ${REPO}\n` +
  `Removed tag 'ready_for_work' from issue #${id} on ${REPO}\n` +
  `Tag 'needs_input' not present on issue #${id} — nothing to do.\n`;

// Parity test for the "auto-fix-all-queue-push" migrated entrypoint
// (issue #264) — see docs/agents/architecture/script-engine.md's
// "output/exit-code contract" and
// docs/agents/plans/264-migrate-auto-fix-all-queue-entrypoint-save-next-wait-next-push-pop-empty-list-to-native-node-js/node.md's
// "Shared contracts". Runs
// auto-fix-all/scripts/queue_push_shell.sh (invoked directly, NOT
// through the auto-fix-all/scripts/queue.sh engine_dispatch shim — so
// this isn't circular) and `core/bin/arcanum auto-fix-all-queue-push`
// against identically-seeded fixture state, asserting byte-identical
// stdout and exit code for both.
//
// `push` best-effort tag-mutates the affected GitHub issues, so — per
// the repo-wide "no real network calls in specs" rule — its fixtures
// are git repos with a github.com-shaped `origin` (so
// `Origin.js`/`origin.sh` can resolve `{ domain, repo }`), and both
// `gh` (shell side) and `fetch` (native side) are replaced:
//   - `gh` itself is replaced (via a `PATH`-prepended fake binary, see
//     fakeGhBin.js) for both sides — the shell script's `gh issue
//     view`/`gh issue edit` calls and the native side's
//     `GithubToken#get`'s `gh auth token` call.
//   - the native side's raw `fetch` calls to `api.github.com` are
//     replaced by preloading fakeGithubApiFetchPreload.js's `queue`
//     mode via `node --import` (monkey-patches the global `fetch`
//     before `core/bin/arcanum` is ever imported).
//
// None of this touches the real network at any point.
describe('auto-fix-all-queue-* parity (shell vs. native) — push', () => {
  itMatchesShellForQueueOp('rejects with the same exit code and empty stdout when no ids are given', {
    op: 'push',
    github: true,
    seed: ['existing'],
    expectedCode: NON_ZERO,
    expectedStdout: ''
  });

  itMatchesShellForQueueOp('matches shell output/exit code for a successful push, appending to the existing queue', {
    op: 'push',
    github: true,
    seed: ['existing'],
    args: ['30'],
    env: LABELS_ENV,
    fakeFetch: true,
    expectedCode: 0,
    // See the equivalent `save` test's comment: the label mutation's
    // own per-tag stdout lines follow the `Pushed: ...` confirmation.
    expectedStdout:
      'Pushed: 30\n' +
      'Added tag \'enqueued\' to issue #30 on darthjee/arcanum-queue-fixture\n' +
      'Removed tag \'ready_for_work\' from issue #30 on darthjee/arcanum-queue-fixture\n' +
      'Tag \'needs_input\' not present on issue #30 — nothing to do.\n',
    followUp: { op: 'list', expectedStdout: 'existing\n30\n' }
  });

  itMatchesShellForQueueOp('matches shell output/exit code when a label mutation\'s own gh/fetch update call fails (best-effort)', {
    op: 'push',
    github: true,
    seed: ['existing'],
    args: ['30'],
    env: { FAKE_GH_ISSUE_EDIT_FAIL: '1', FAKE_FETCH_ISSUE_EDIT_FAIL: '1', ...LABELS_ENV },
    fakeFetch: true,
    expectedCode: 0,
    // Both the `enqueued` add and the `ready_for_work` remove reach
    // (and fail at) the `gh issue edit`/`PATCH` update call, so only
    // stderr gets their failure messages; the `needs_input` remove is a
    // no-op (label never present) and never reaches that call, so its
    // "nothing to do" line still lands on stdout.
    expectedStdout:
      'Pushed: 30\n' +
      'Tag \'needs_input\' not present on issue #30 — nothing to do.\n'
  });

  describe('"blocked by" entry check', () => {
    itMatchesShellForQueueOp('accepts an id whose open blocker is already in the queue', {
      op: 'push', github: true, seed: ['1'], args: ['30'], fakeFetch: true, expectedCode: 0,
      env: blockedBy({ 30: [blocker(1)] }),
      expectedStdout: `Pushed: 30\n${tagLines('30')}`,
      followUp: { op: 'list', expectedStdout: '1\n30\n' }
    });

    itMatchesShellForQueueOp('refuses an id whose open blocker is not queued, writing nothing', {
      op: 'push', github: true, seed: ['existing'], args: ['30'], fakeFetch: true, expectedCode: 0,
      env: blockedBy({ 30: [blocker(99)] }),
      expectedStdout: '#30 is blocked by #99 — queue #99 first\nPushed: \n',
      followUp: { op: 'list', expectedStdout: 'existing\n' }
    });

    itMatchesShellForQueueOp('accepts a blocker pushed earlier in the same call', {
      op: 'push', github: true, seed: [], args: ['30', '31'], fakeFetch: true, expectedCode: 0,
      env: blockedBy({ 31: [blocker(30)] }),
      expectedStdout: `Pushed: 30 31\n${tagLines('30')}${tagLines('31')}`,
      followUp: { op: 'list', expectedStdout: '30\n31\n' }
    });

    itMatchesShellForQueueOp('refuses the dependent and pushes the blocker when the order is inverted', {
      op: 'push', github: true, seed: [], args: ['31', '30'], fakeFetch: true, expectedCode: 0,
      env: blockedBy({ 31: [blocker(30)] }),
      expectedStdout: `#31 is blocked by #30 — queue #30 first\nPushed: 30\n${tagLines('30')}`,
      followUp: { op: 'list', expectedStdout: '30\n' }
    });

    itMatchesShellForQueueOp('refuses an id whose blocker was closed as not planned', {
      op: 'push', github: true, seed: [], args: ['30'], fakeFetch: true, expectedCode: 0,
      env: blockedBy({ 30: [blocker(7, { state: 'closed', reason: 'not_planned' })] }),
      expectedStdout: '#30 is blocked by #7, closed as not planned\nPushed: \n'
    });

    itMatchesShellForQueueOp('accepts an id whose blocker was closed as completed', {
      op: 'push', github: true, seed: [], args: ['30'], fakeFetch: true, expectedCode: 0,
      env: blockedBy({ 30: [blocker(7, { state: 'closed', reason: 'completed' })] }),
      expectedStdout: `Pushed: 30\n${tagLines('30')}`
    });

    itMatchesShellForQueueOp('refuses an id whose open blocker is in another repository', {
      op: 'push', github: true, seed: ['5'], args: ['30'], fakeFetch: true, expectedCode: 0,
      env: blockedBy({ 30: [blocker(5, { repo: 'other/repo' })] }),
      expectedStdout: '#30 is blocked by other/repo#5, which is outside this queue\nPushed: \n'
    });

    itMatchesShellForQueueOp('refuses both ids of a dependency cycle', {
      op: 'push', github: true, seed: [], args: ['30', '31'], fakeFetch: true, expectedCode: 0,
      env: blockedBy({ 30: [blocker(31)], 31: [blocker(30)] }),
      expectedStdout:
        '#30 is blocked by #31 — queue #31 first\n' +
        '#31 is blocked by #30 — queue #30 first\n' +
        'Pushed: \n'
    });

    itMatchesShellForQueueOp('writes the id with prefixed warnings under the warn policy', {
      op: 'push', github: true, seed: [], args: ['30'], fakeFetch: true, expectedCode: 0,
      env: blockedBy({ 30: [blocker(99)] }),
      localConfig: { 'auto-fix-all': { queue: { blocked_policy: 'warn' } } },
      expectedStdout: `warning: #30 is blocked by #99 — queue #99 first\nPushed: 30\n${tagLines('30')}`,
      followUp: { op: 'list', expectedStdout: '30\n' }
    });

    itMatchesShellForQueueOp('accepts the id with a note when the blockers cannot be fetched', {
      op: 'push', github: true, seed: [], args: ['30'], fakeFetch: true, expectedCode: 0,
      env: { ...LABELS_ENV, FAKE_FETCH_BLOCKED_BY_FAIL: '1' },
      expectedStdout: `could not fetch blockers of #30; pop time will check\nPushed: 30\n${tagLines('30')}`
    });
  });
});
