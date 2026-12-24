import SpecPreflight from '../../../../lib/commands/shared/SpecPreflight.js';
import SpecResolve from '../../../../lib/commands/shared/SpecResolve.js';
import GithubIssueService from '../../../../lib/services/GithubIssueService.js';
import { captureRejection } from '../../../support/utils/captureRejection.js';
import { createSpecRepo } from '../../../support/utils/specRepo.js';

const TOPIC = 'docs/agents/specs/my-topic';
const HUB = `${TOPIC}/specs.md`;
const OTHER_HUB = 'docs/agents/specs/other-topic/specs.md';
const POINTER = `**Spec hub:** [${HUB}](${HUB})`;
const PLAN_DIR = 'docs/agents/plans/994-topic';
const USAGE = 'Usage: spec-preflight <repo_path> <issue_id> <plan_dir>';

/**
 * @param {string} verdict - `ok` or `fail`.
 * @param {string} [summary] - the SUMMARY value.
 * @param {string} [hub] - the HUB value, printed only for an `ok` verdict.
 * @param {string[]} [parts] - the PART values, printed only for an `ok` verdict.
 * @returns {string} the output lines.
 */
const output = (verdict, summary = '', hub = '', parts = []) => {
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
const changed = (hub, issueId = '994') => `spec changed since planning: ${hub}; run /plan-issue ${issueId} to re-plan or re-stamp`;

describe('SpecPreflight', () => {
  let body;
  let result;
  let invalidDetail;
  let plan;
  let getIssue;
  let issueClient;
  let resolver;
  let drift;
  let command;

  beforeEach(() => {
    body = POINTER;
    result = { state: 'none', hub: null, parts: [], warnings: [] };
    invalidDetail = null;
    plan = { drift: 'no_spec' };
    getIssue = jasmine.createSpy('getIssue').and.callFake(async () => ({ body }));
    resolver = { explain: jasmine.createSpy('explain').and.callFake(async () => ({ result, invalidDetail })) };
    drift = { check: jasmine.createSpy('check').and.callFake(async () => plan) };

    const githubIssueService = new GithubIssueService();

    issueClient = spyOn(githubIssueService, 'issueClient').and.returnValue({ getIssue });
    command = new SpecPreflight({ repoPath: '/repo' }, { githubIssueService, resolver, drift });
  });

  describe('#run', () => {
    it('fetches the live body of the issue from the target repo and resolves it', async () => {
      await command.run('994', PLAN_DIR);

      expect(issueClient).toHaveBeenCalledWith('/repo');
      expect(getIssue).toHaveBeenCalledWith('994');
      expect(resolver.explain).toHaveBeenCalledWith(POINTER);
    });

    describe('when the issue declares no spec', () => {
      it('is ok when the plan names no spec (rule 2)', async () => {
        expect(await command.run('994', PLAN_DIR)).toEqual(output('ok'));
      });

      it('prints an empty HUB line and no PART lines (rule 2)', async () => {
        expect(await command.run('994', PLAN_DIR)).toEqual('PREFLIGHT=ok\nSUMMARY=\nHUB=\n');
      });

      it('fails when the plan names a spec (rule 3)', async () => {
        plan = { hub: HUB, stamped: null, revision: 'sha256:a', drift: 'unstamped' };

        expect(await command.run('994', PLAN_DIR)).toEqual(output('fail', changed(HUB)));
      });
    });

    describe('when the issue declares a ready spec', () => {
      beforeEach(() => {
        result = { state: 'ready', hub: HUB, parts: [`${TOPIC}/a.md`], warnings: [] };
      });

      it('fails when the plan names no spec (rule 4)', async () => {
        expect(await command.run('994', PLAN_DIR)).toEqual(output('fail', changed(HUB)));
      });

      it('fails, naming the issue hub, when the plan names another hub (rule 5)', async () => {
        plan = { hub: OTHER_HUB, stamped: 'sha256:a', revision: 'sha256:a', drift: 'none' };

        expect(await command.run('994', PLAN_DIR)).toEqual(output('fail', changed(HUB)));
      });

      it('is ok when the revision is unchanged (rule 6a)', async () => {
        plan = { hub: HUB, stamped: 'sha256:a', revision: 'sha256:a', drift: 'none' };

        expect(await command.run('994', PLAN_DIR)).toEqual(output('ok', '', HUB, [`${TOPIC}/a.md`]));
      });

      it('is ok when the revision is unchanged, even with the Spec Generation label (rule 6a)', async () => {
        plan = { hub: HUB, stamped: 'sha256:a', revision: 'sha256:a', drift: 'none' };
        getIssue.and.callFake(async () => ({ body, labels: [{ name: 'Spec Generation' }] }));

        expect(await command.run('994', PLAN_DIR)).toEqual(output('ok', '', HUB, [`${TOPIC}/a.md`]));
      });

      it('is ok when the plan is unstamped (rule 6b)', async () => {
        plan = { hub: HUB, stamped: null, revision: 'sha256:a', drift: 'unstamped' };

        expect(await command.run('994', PLAN_DIR)).toEqual(output('ok', '', HUB, [`${TOPIC}/a.md`]));
      });

      it('prints the HUB line and the PART lines in resolver order', async () => {
        result = { state: 'ready', hub: HUB, parts: [`${TOPIC}/storage.md`, `${TOPIC}/api.md`], warnings: [] };
        plan = { hub: HUB, stamped: 'sha256:a', revision: 'sha256:a', drift: 'none' };

        expect(await command.run('994', PLAN_DIR)).toEqual([
          'PREFLIGHT=ok', 'SUMMARY=', `HUB=${HUB}`, `PART=${TOPIC}/storage.md`, `PART=${TOPIC}/api.md`, ''
        ].join('\n'));
      });

      it('prints no PART line for a single-file hub', async () => {
        result = { state: 'ready', hub: HUB, parts: [], warnings: [] };
        plan = { hub: HUB, stamped: 'sha256:a', revision: 'sha256:a', drift: 'none' };

        expect(await command.run('994', PLAN_DIR)).toEqual(`PREFLIGHT=ok\nSUMMARY=\nHUB=${HUB}\n`);
      });

      it('replaces newlines in the paths with a space', async () => {
        result = { state: 'ready', hub: 'a\nb', parts: ['c\r\nd'], warnings: [] };
        plan = { hub: 'a\nb', stamped: 'sha256:a', revision: 'sha256:a', drift: 'none' };

        expect(await command.run('994', PLAN_DIR)).toEqual('PREFLIGHT=ok\nSUMMARY=\nHUB=a b\nPART=c  d\n');
      });

      it('fails when the revision changed (rule 6c)', async () => {
        plan = { hub: HUB, stamped: 'sha256:a', revision: 'sha256:b', drift: 'changed' };

        expect(await command.run('994', PLAN_DIR)).toEqual(output('fail', changed(HUB)));
      });

      it('fails when the plan hub is missing (rule 6d)', async () => {
        plan = { hub: HUB, stamped: 'sha256:a', drift: 'missing' };

        expect(await command.run('994', PLAN_DIR)).toEqual(output('fail', changed(HUB)));
      });

      it('reads the plan from the directory it was given', async () => {
        await command.run('994', PLAN_DIR);

        expect(drift.check).toHaveBeenCalledWith(PLAN_DIR);
      });
    });

    describe('the recovery hint', () => {
      beforeEach(() => {
        result = { state: 'ready', hub: HUB, parts: [], warnings: [] };
      });

      it('points to /plan-issue with the issue id', async () => {
        expect(await command.run('994', PLAN_DIR)).toEqual(output('fail', changed(HUB)));
      });

      it('names the issue id, not the plan directory', async () => {
        expect(await command.run('12', `${PLAN_DIR}/`)).toEqual(output('fail', changed(HUB, '12')));
      });
    });

    describe('when the spec is not ready (rule 1)', () => {
      let repo;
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
        repo = await createSpecRepo();

        const githubIssueService = new GithubIssueService();

        spyOn(githubIssueService, 'issueClient').and.returnValue({ getIssue });
        command = new SpecPreflight({ repoPath: repo.repoPath }, { githubIssueService, drift });
        resolve = new SpecResolve({ repoPath: repo.repoPath }, { githubIssueService });
      });

      afterEach(async () => {
        await repo.cleanup();
      });

      it('fails with the summary auto-plan-issue builds, for a missing spec', async () => {
        const expected = await byHand();

        expect(expected).toContain('spec not ready: missing at ');
        expect(await command.run('994', PLAN_DIR)).toEqual(output('fail', expected));
      });

      it('fails with the summary auto-plan-issue builds, for a partial spec', async () => {
        await repo.write(HUB, '# Spec\n\n## Parts\n\n- [a](a.md)\n');
        await repo.commit('add hub');

        const expected = await byHand();

        expect(expected).toContain('spec not ready: partial at ');
        expect(await command.run('994', PLAN_DIR)).toEqual(output('fail', expected));
      });

      it('fails with the summary auto-plan-issue builds, for an invalid pointer', async () => {
        body = `**Spec hub:** [${HUB}](${OTHER_HUB})`;

        const expected = await byHand();

        expect(expected).toContain('spec not ready: invalid at ');
        expect(await command.run('994', PLAN_DIR)).toEqual(output('fail', expected));
      });

      it('fails for a malformed pointer, naming what it declares', async () => {
        body = '**Spec hub:** nothing useful';

        const summary = (await command.run('994', PLAN_DIR)).split('\n')[1];

        expect(summary).toMatch(/^SUMMARY=spec not ready: invalid at nothing useful; /);
      });

      it('does not read the plan', async () => {
        await command.run('994', PLAN_DIR);

        expect(drift.check).not.toHaveBeenCalled();
      });
    });

    describe('the Spec Generation exemption', () => {
      let repo;
      let resolve;
      let labels;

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
        repo = await createSpecRepo();
        labels = [{ name: 'Spec Generation' }];
        getIssue = jasmine.createSpy('getIssue').and.callFake(async () => ({ body, labels }));

        const githubIssueService = new GithubIssueService();

        spyOn(githubIssueService, 'issueClient').and.returnValue({ getIssue });
        command = new SpecPreflight({ repoPath: repo.repoPath }, { githubIssueService, drift });
        resolve = new SpecResolve({ repoPath: repo.repoPath }, { githubIssueService });
      });

      afterEach(async () => {
        await repo.cleanup();
      });

      it('is ok for a spec that never existed (the fix)', async () => {
        expect(await command.run('994', PLAN_DIR)).toEqual(output('ok'));
        expect(drift.check).not.toHaveBeenCalled();
      });

      it('still fails for a spec that was folded/deleted', async () => {
        await repo.write(HUB, '# Spec\n');
        await repo.commit('add hub');
        await repo.git('rm', '--quiet', HUB);
        await repo.commit('remove hub');

        const expected = await byHand();

        expect(expected).toContain('spec not ready: missing at ');
        expect(await command.run('994', PLAN_DIR)).toEqual(output('fail', expected));
      });

      it('still fails for a partial spec', async () => {
        await repo.write(HUB, '# Spec\n\n## Parts\n\n- [a](a.md)\n');
        await repo.commit('add hub');

        const expected = await byHand();

        expect(expected).toContain('spec not ready: partial at ');
        expect(await command.run('994', PLAN_DIR)).toEqual(output('fail', expected));
      });

      it('still fails for an invalid pointer', async () => {
        body = `**Spec hub:** [${HUB}](${OTHER_HUB})`;

        const expected = await byHand();

        expect(expected).toContain('spec not ready: invalid at ');
        expect(await command.run('994', PLAN_DIR)).toEqual(output('fail', expected));
      });

      it('does not exempt a missing spec without the label (regression guard)', async () => {
        labels = [];

        const expected = await byHand();

        expect(expected).toContain('spec not ready: missing at ');
        expect(await command.run('994', PLAN_DIR)).toEqual(output('fail', expected));
      });
    });

    it('replaces newlines in the summary with a space', async () => {
      result = { state: 'none', hub: null, parts: [], warnings: [] };
      plan = { hub: 'a\nb', drift: 'unstamped' };

      expect(await command.run('994', PLAN_DIR)).toEqual(output('fail', changed('a b')));
    });

    it('lets an error from the plan check bubble up', async () => {
      drift.check.and.rejectWith(new Error(`no plan.md in /repo/${PLAN_DIR}`));

      const error = await captureRejection(command.run('994', PLAN_DIR));

      expect(error.message).toEqual(`no plan.md in /repo/${PLAN_DIR}`);
    });

    it('lets a failed issue fetch bubble up', async () => {
      getIssue.and.rejectWith(new Error('could not fetch issue #994'));

      const error = await captureRejection(command.run('994', PLAN_DIR));

      expect(error.message).toEqual('could not fetch issue #994');
    });

    [
      ['no arguments', []],
      ['a non-numeric issue id', ['abc', PLAN_DIR]],
      ['no plan dir', ['994']],
      ['an empty plan dir', ['994', '']],
      ['a plan dir starting with a dash', ['994', '--plan']]
    ].forEach(([title, args]) => {
      it(`prints usage for ${title}`, async () => {
        const error = await captureRejection(command.run(...args));

        expect(error.message).toEqual(USAGE);
        expect(getIssue).not.toHaveBeenCalled();
      });
    });
  });

  describe('#inspect', () => {
    it('reports ok with the resolver and plan results', async () => {
      result = { state: 'ready', hub: HUB, parts: [], warnings: [] };
      plan = { hub: HUB, stamped: 'sha256:a', revision: 'sha256:a', drift: 'none' };

      expect(await command.inspect('994', PLAN_DIR)).toEqual({ verdict: 'ok', summary: '', result, plan });
    });

    it('reports changed with the summary when the spec changed since planning', async () => {
      result = { state: 'ready', hub: HUB, parts: [], warnings: [] };
      plan = { hub: HUB, stamped: 'sha256:a', revision: 'sha256:b', drift: 'changed' };

      expect(await command.inspect('994', PLAN_DIR)).toEqual({ verdict: 'changed', summary: changed(HUB), result, plan });
    });

    it('reports not_ready without reading the plan', async () => {
      result = {
        state: 'not_ready', reason: 'missing', hub: HUB, parts: [], missing_parts: [HUB],
        source_line: POINTER, warnings: [], evidence: { [HUB]: { history: 'none', commit: null, renamed_to: null, folded_into: [] } }
      };

      const inspection = await command.inspect('994', PLAN_DIR);

      expect(inspection.verdict).toEqual('not_ready');
      expect(inspection.summary).toMatch(/^spec not ready: missing at /);
      expect(inspection.plan).toBeNull();
      expect(drift.check).not.toHaveBeenCalled();
    });
  });
});
