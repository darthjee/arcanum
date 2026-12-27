import { NON_ZERO, itMatchesShellForQueueOp } from '../../support/sharedExamples/queueParitySharedExamples.js';

const LABELS_ENV = { FAKE_GH_ISSUE_LABELS: '', FAKE_FETCH_ISSUE_LABELS: '' };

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
  `Tag 'ready_for_work' not present on issue #${id} — nothing to do.\n` +
  `Tag 'needs_input' not present on issue #${id} — nothing to do.\n`;

// Parity test for the "auto-fix-all-queue-save" migrated entrypoint
// (issue #264) — see docs/agents/architecture/script-engine.md's
// "output/exit-code contract" and
// docs/agents/plans/264-migrate-auto-fix-all-queue-entrypoint-save-next-wait-next-push-pop-empty-list-to-native-node-js/node.md's
// "Shared contracts". Runs
// auto-fix-all/scripts/queue_save_shell.sh (invoked directly, NOT
// through the auto-fix-all/scripts/queue.sh engine_dispatch shim — so
// this isn't circular) and `core/bin/arcanum auto-fix-all-queue-save`
// against identically-seeded fixture state, asserting byte-identical
// stdout and exit code for both.
//
// `save` best-effort tag-mutates the affected GitHub issues, so — per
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
describe('auto-fix-all-queue-* parity (shell vs. native) — save', () => {
  itMatchesShellForQueueOp('rejects with the same exit code and empty stdout when no ids are given', {
    op: 'save',
    github: true,
    expectedCode: NON_ZERO,
    expectedStdout: ''
  });

  itMatchesShellForQueueOp('matches shell output/exit code for a successful save, with the label mutation succeeding', {
    op: 'save',
    github: true,
    args: ['10', '20'],
    env: { FAKE_GH_ISSUE_LABELS: '', FAKE_FETCH_ISSUE_LABELS: '' },
    fakeFetch: true,
    expectedCode: 0,
    // `tag_mutate_add_label`/`tag_mutate_remove_label` (and their
    // native `_mutateTag` counterpart) print their own per-tag
    // success/no-op line to stdout, after the `Queue saved: ...`
    // confirmation — see AutoFixAllQueue.js#_mutateTag's doc comment.
    expectedStdout:
      'Queue saved: 10 20\n' +
      'Added tag \'enqueued\' to issue #10 on darthjee/arcanum-queue-fixture\n' +
      'Tag \'ready_for_work\' not present on issue #10 — nothing to do.\n' +
      'Tag \'needs_input\' not present on issue #10 — nothing to do.\n' +
      'Added tag \'enqueued\' to issue #20 on darthjee/arcanum-queue-fixture\n' +
      'Tag \'ready_for_work\' not present on issue #20 — nothing to do.\n' +
      'Tag \'needs_input\' not present on issue #20 — nothing to do.\n'
  });

  itMatchesShellForQueueOp('matches shell output/exit code even when the label mutation fails entirely (best-effort)', {
    op: 'save',
    github: true,
    args: ['10'],
    env: { FAKE_GH_ISSUE_VIEW_FAIL: '1', FAKE_FETCH_ISSUE_VIEW_FAIL: '1' },
    fakeFetch: true,
    expectedCode: 0,
    expectedStdout: 'Queue saved: 10\n'
  });

  describe('"blocked by" entry check', () => {
    itMatchesShellForQueueOp('accepts a blocker saved earlier in the same call', {
      op: 'save', github: true, args: ['30', '31'], fakeFetch: true, expectedCode: 0,
      env: blockedBy({ 31: [blocker(30)] }),
      expectedStdout: `Queue saved: 30 31\n${tagLines('30')}${tagLines('31')}`,
      followUp: { op: 'list', expectedStdout: '30\n31\n' }
    });

    itMatchesShellForQueueOp('refuses an id whose open blocker is not in the saved list, leaving the queue untouched', {
      op: 'save', github: true, seed: ['existing'], args: ['30'], fakeFetch: true, expectedCode: 0,
      env: blockedBy({ 30: [blocker(99)] }),
      expectedStdout: '#30 is blocked by #99 — queue #99 first\nQueue saved: \n',
      followUp: { op: 'list', expectedStdout: 'existing\n' }
    });

    itMatchesShellForQueueOp('refuses the dependent and saves the blocker when the order is inverted', {
      op: 'save', github: true, args: ['31', '30'], fakeFetch: true, expectedCode: 0,
      env: blockedBy({ 31: [blocker(30)] }),
      expectedStdout: `#31 is blocked by #30 — queue #30 first\nQueue saved: 30\n${tagLines('30')}`,
      followUp: { op: 'list', expectedStdout: '30\n' }
    });

    itMatchesShellForQueueOp('does not count the existing queue as ahead (save overwrites it)', {
      op: 'save', github: true, seed: ['1'], args: ['30'], fakeFetch: true, expectedCode: 0,
      env: blockedBy({ 30: [blocker(1)] }),
      expectedStdout: '#30 is blocked by #1 — queue #1 first\nQueue saved: \n'
    });

    itMatchesShellForQueueOp('writes the id with prefixed warnings under the warn policy', {
      op: 'save', github: true, args: ['30'], fakeFetch: true, expectedCode: 0,
      env: blockedBy({ 30: [blocker(7, { state: 'closed', reason: 'not_planned' })] }),
      localConfig: { 'auto-fix-all': { queue: { blocked_policy: 'warn' } } },
      expectedStdout: `warning: #30 is blocked by #7, closed as not planned\nQueue saved: 30\n${tagLines('30')}`
    });

    itMatchesShellForQueueOp('accepts the id with a note when the blockers cannot be fetched', {
      op: 'save', github: true, args: ['30'], fakeFetch: true, expectedCode: 0,
      env: { ...LABELS_ENV, FAKE_FETCH_BLOCKED_BY_FAIL: '1' },
      expectedStdout: `could not fetch blockers of #30; pop time will check\nQueue saved: 30\n${tagLines('30')}`
    });
  });
});
