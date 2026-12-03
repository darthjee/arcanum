// Fixture scenarios shared by the shell-vs-native parity specs of
// "auto-fix-all-wait-ci" and "auto-fix-all-wait-ci-and-merge" (issue
// #950). Time is driven purely by fixture timestamps (far past/future)
// plus a per-call deadline of 0 — a single poll, never a real wait.

const PAST = '2000-01-01T00:00:00Z';
const FUTURE = '2999-01-01T00:00:00Z';

const completed = (name, conclusion, startedAt) => ({ name, status: 'completed', conclusion, started_at: startedAt });
const unfinished = (name, status, startedAt) => ({ name, status, conclusion: null, started_at: startedAt });

/** A passing scenario made only of the non-`success` passing conclusions. */
export const NEUTRAL_AND_SKIPPED = {
  title: 'runs concluding success, neutral or skipped',
  checkRuns: [completed('build', 'success'), completed('lint', 'neutral'), completed('e2e', 'skipped')],
  expected: 'passed\n'
};

/** Every scenario whose outcome is not `passed`. */
export const NOT_PASSED_SCENARIOS = [
  {
    title: 'an action_required run beside a successful one',
    checkRuns: [completed('build', 'success'), completed('codacy', 'action_required')],
    expected: 'stuck\ncodacy\n'
  },
  {
    title: 'an in-progress run started long ago',
    checkRuns: [completed('build', 'success', PAST), unfinished('e2e', 'in_progress', PAST)],
    expected: 'timeout\ne2e\n'
  },
  {
    title: 'an in-progress run started in the future',
    checkRuns: [unfinished('e2e', 'in_progress', FUTURE)],
    expected: 'pending\n'
  },
  {
    title: 'no check-runs on an old commit',
    checkRuns: [],
    commitDate: PAST,
    expected: 'timeout\n'
  },
  {
    title: 'no check-runs on a recent commit',
    checkRuns: [],
    expected: 'pending\n'
  },
  {
    title: 'a queued run with no started_at on an old commit',
    checkRuns: [unfinished('e2e', 'queued', null)],
    commitDate: PAST,
    expected: 'timeout\ne2e\n'
  },
  {
    title: 'an unusable commit date',
    checkRuns: [],
    commitDate: 'not-a-date',
    expected: 'pending\n'
  },
  {
    title: 'an old completed run with an unclassified conclusion',
    checkRuns: [completed('odd', 'startup_failure', PAST)],
    expected: 'timeout\n'
  }
];

/**
 * @param {{checkRuns: Array, commitDate?: string}} scenario - the scenario.
 * @returns {object} the env vars steering both the fake `gh` and the fake
 *   `fetch` into `scenario`, with a single-poll deadline.
 */
export function scenarioEnv({ checkRuns, commitDate = '' }) {
  const json = JSON.stringify(checkRuns);

  return {
    ARCANUM_WAIT_CI_DEADLINE_SECONDS: '0',
    FAKE_GH_PR_NUMBER: '42',
    FAKE_FETCH_PR_NUMBER: '42',
    FAKE_GH_HEAD_SHA: 'sha-scenario',
    FAKE_FETCH_HEAD_SHA: 'sha-scenario',
    FAKE_GH_CHECK_RUNS_JSON: json,
    FAKE_FETCH_CHECK_RUNS_JSON: json,
    FAKE_GH_COMMIT_DATE: commitDate,
    FAKE_FETCH_COMMIT_DATE: commitDate
  };
}
