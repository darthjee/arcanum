import SpecPreflight from '../../../lib/commands/shared/SpecPreflight.js';
import SpecResolve from '../../../lib/commands/shared/SpecResolve.js';
import IssueClientFactory from '../../../lib/utils/github/IssueClientFactory.js';
import { createSpecRepo } from '../utils/specRepo.js';

export const TOPIC = 'docs/agents/specs/my-topic';
export const HUB = `${TOPIC}/specs.md`;
export const OTHER_HUB = 'docs/agents/specs/other-topic/specs.md';
export const POINTER = `**Spec hub:** [${HUB}](${HUB})`;
export const PLAN_DIR = 'docs/agents/plans/994-topic';

/**
 * The stdout of a `spec-preflight` verdict.
 * @param {string} verdict - `ok` or `fail`.
 * @param {string} [summary] - the SUMMARY value.
 * @param {string} [hub] - the HUB value, printed only for an `ok` verdict.
 * @param {string[]} [parts] - the PART values, printed only for an `ok` verdict.
 * @returns {string} the output lines.
 */
export const output = (verdict, summary = '', hub = '', parts = []) => {
  const lines = [`PREFLIGHT=${verdict}`, `SUMMARY=${summary}`];

  if (verdict === 'ok') {
    lines.push(`HUB=${hub}`, ...parts.map((part) => `PART=${part}`));
  }

  return `${lines.join('\n')}\n`;
};

/**
 * @param {string} hub - the hub the summary names.
 * @param {string} [issueId] - the issue id the hint names.
 * @returns {string} the `spec changed since planning:` summary.
 */
export const changed = (hub, issueId = '994') => `spec changed since planning: ${hub}; run /plan-issue ${issueId} to re-plan or re-stamp`;

/**
 * Wires up a `SpecPreflight` command with faked issue, resolver and plan
 * check. Call it inside `describe`.
 * @returns {object} a mutable state object (`body`, `result`,
 *   `invalidDetail`, `plan`, `getIssue`, `issueClient`, `resolver`, `drift`,
 *   `command`), populated once `beforeEach` runs.
 */
export function specPreflightFixture() {
  const state = {};

  beforeEach(() => {
    state.body = POINTER;
    state.result = { state: 'none', hub: null, parts: [], warnings: [] };
    state.invalidDetail = null;
    state.plan = { drift: 'no_spec' };
    state.getIssue = jasmine.createSpy('getIssue').and.callFake(async () => ({ body: state.body }));
    state.resolver = {
      explain: jasmine.createSpy('explain')
        .and.callFake(async () => ({ result: state.result, invalidDetail: state.invalidDetail }))
    };
    state.drift = { check: jasmine.createSpy('check').and.callFake(async () => state.plan) };

    const issueClientFactory = new IssueClientFactory();

    state.issueClient = spyOn(issueClientFactory, 'issueClient').and.returnValue({ getIssue: state.getIssue });
    state.command = new SpecPreflight(
      { repoPath: '/repo' }, { issueClientFactory, resolver: state.resolver, drift: state.drift }
    );
  });

  return state;
}

/**
 * Points a `specPreflightFixture` command at a throwaway git repo with the
 * real resolver. Call it inside the same `describe`, after the fixture.
 * @param {object} state - the `specPreflightFixture` state; gains `repo`.
 * @returns {{byHand: () => Promise<string>}} `byHand` builds the summary
 *   `auto-plan-issue` builds by hand from `spec-resolve`'s output.
 */
export function specPreflightRepoSetup(state) {
  let resolve;

  /**
   * What `auto-plan-issue` builds by hand from `spec-resolve`'s output.
   * @returns {Promise<string>} the summary.
   */
  const byHand = async () => {
    const lines = Object.fromEntries((await resolve.run('994')).trimEnd().split('\n')
      .map((line) => [line.slice(0, line.indexOf('=')), line.slice(line.indexOf('=') + 1)]));
    const link = lines.SOURCE_LINE.match(/\]\(([^)\s]+)\)/);

    return `spec not ready: ${lines.REASON} at ${link ? link[1] : lines.HUB}; ${lines.MESSAGE}`;
  };

  beforeEach(async () => {
    state.repo = await createSpecRepo();

    const issueClientFactory = new IssueClientFactory();

    spyOn(issueClientFactory, 'issueClient').and.returnValue({ getIssue: state.getIssue });
    state.command = new SpecPreflight({ repoPath: state.repo.repoPath }, { issueClientFactory, drift: state.drift });
    resolve = new SpecResolve({ repoPath: state.repo.repoPath }, { issueClientFactory });
  });

  afterEach(async () => {
    await state.repo.cleanup();
  });

  return { byHand };
}
