import {
  HUB, OTHER_HUB, PLAN_DIR, POINTER, TOPIC, changed, output, specPreflightFixture
} from '../../../../support/factories/specPreflightFixture.js';
import { captureRejection } from '../../../../support/utils/captureRejection.js';

const USAGE = 'Usage: spec-preflight <repo_path> <issue_id> <plan_dir>';

describe('SpecPreflight', () => {
  const fixture = specPreflightFixture();

  describe('#run', () => {
    it('fetches the live body of the issue from the target repo and resolves it', async () => {
      await fixture.command.run('994', PLAN_DIR);

      expect(fixture.issueClient).toHaveBeenCalledWith('/repo');
      expect(fixture.getIssue).toHaveBeenCalledWith('994');
      expect(fixture.resolver.explain).toHaveBeenCalledWith(POINTER);
    });

    describe('when the issue declares no spec', () => {
      it('is ok when the plan names no spec (rule 2)', async () => {
        expect(await fixture.command.run('994', PLAN_DIR)).toEqual(output('ok'));
      });

      it('prints an empty HUB line and no PART lines (rule 2)', async () => {
        expect(await fixture.command.run('994', PLAN_DIR)).toEqual('PREFLIGHT=ok\nSUMMARY=\nHUB=\n');
      });

      it('fails when the plan names a spec (rule 3)', async () => {
        fixture.plan = { hub: HUB, stamped: null, revision: 'sha256:a', drift: 'unstamped' };

        expect(await fixture.command.run('994', PLAN_DIR)).toEqual(output('fail', changed(HUB)));
      });
    });

    describe('when the issue declares a ready spec', () => {
      beforeEach(() => {
        fixture.result = { state: 'ready', hub: HUB, parts: [`${TOPIC}/a.md`], warnings: [] };
      });

      it('fails when the plan names no spec (rule 4)', async () => {
        expect(await fixture.command.run('994', PLAN_DIR)).toEqual(output('fail', changed(HUB)));
      });

      it('fails, naming the issue hub, when the plan names another hub (rule 5)', async () => {
        fixture.plan = { hub: OTHER_HUB, stamped: 'sha256:a', revision: 'sha256:a', drift: 'none' };

        expect(await fixture.command.run('994', PLAN_DIR)).toEqual(output('fail', changed(HUB)));
      });

      it('is ok when the revision is unchanged (rule 6a)', async () => {
        fixture.plan = { hub: HUB, stamped: 'sha256:a', revision: 'sha256:a', drift: 'none' };

        expect(await fixture.command.run('994', PLAN_DIR)).toEqual(output('ok', '', HUB, [`${TOPIC}/a.md`]));
      });

      it('is ok when the revision is unchanged, even with the Spec Generation label (rule 6a)', async () => {
        fixture.plan = { hub: HUB, stamped: 'sha256:a', revision: 'sha256:a', drift: 'none' };
        fixture.getIssue.and.callFake(async () => ({ body: fixture.body, labels: [{ name: 'Spec Generation' }] }));

        expect(await fixture.command.run('994', PLAN_DIR)).toEqual(output('ok', '', HUB, [`${TOPIC}/a.md`]));
      });

      it('is ok when the plan is unstamped (rule 6b)', async () => {
        fixture.plan = { hub: HUB, stamped: null, revision: 'sha256:a', drift: 'unstamped' };

        expect(await fixture.command.run('994', PLAN_DIR)).toEqual(output('ok', '', HUB, [`${TOPIC}/a.md`]));
      });

      it('prints the HUB line and the PART lines in resolver order', async () => {
        fixture.result = { state: 'ready', hub: HUB, parts: [`${TOPIC}/storage.md`, `${TOPIC}/api.md`], warnings: [] };
        fixture.plan = { hub: HUB, stamped: 'sha256:a', revision: 'sha256:a', drift: 'none' };

        expect(await fixture.command.run('994', PLAN_DIR)).toEqual([
          'PREFLIGHT=ok', 'SUMMARY=', `HUB=${HUB}`, `PART=${TOPIC}/storage.md`, `PART=${TOPIC}/api.md`, ''
        ].join('\n'));
      });

      it('prints no PART line for a single-file hub', async () => {
        fixture.result = { state: 'ready', hub: HUB, parts: [], warnings: [] };
        fixture.plan = { hub: HUB, stamped: 'sha256:a', revision: 'sha256:a', drift: 'none' };

        expect(await fixture.command.run('994', PLAN_DIR)).toEqual(`PREFLIGHT=ok\nSUMMARY=\nHUB=${HUB}\n`);
      });

      it('replaces newlines in the paths with a space', async () => {
        fixture.result = { state: 'ready', hub: 'a\nb', parts: ['c\r\nd'], warnings: [] };
        fixture.plan = { hub: 'a\nb', stamped: 'sha256:a', revision: 'sha256:a', drift: 'none' };

        expect(await fixture.command.run('994', PLAN_DIR)).toEqual('PREFLIGHT=ok\nSUMMARY=\nHUB=a b\nPART=c  d\n');
      });

      it('fails when the revision changed (rule 6c)', async () => {
        fixture.plan = { hub: HUB, stamped: 'sha256:a', revision: 'sha256:b', drift: 'changed' };

        expect(await fixture.command.run('994', PLAN_DIR)).toEqual(output('fail', changed(HUB)));
      });

      it('fails when the plan hub is missing (rule 6d)', async () => {
        fixture.plan = { hub: HUB, stamped: 'sha256:a', drift: 'missing' };

        expect(await fixture.command.run('994', PLAN_DIR)).toEqual(output('fail', changed(HUB)));
      });

      it('reads the plan from the directory it was given', async () => {
        await fixture.command.run('994', PLAN_DIR);

        expect(fixture.drift.check).toHaveBeenCalledWith(PLAN_DIR);
      });
    });

    describe('the recovery hint', () => {
      beforeEach(() => {
        fixture.result = { state: 'ready', hub: HUB, parts: [], warnings: [] };
      });

      it('points to /plan-issue with the issue id', async () => {
        expect(await fixture.command.run('994', PLAN_DIR)).toEqual(output('fail', changed(HUB)));
      });

      it('names the issue id, not the plan directory', async () => {
        expect(await fixture.command.run('12', `${PLAN_DIR}/`)).toEqual(output('fail', changed(HUB, '12')));
      });
    });

    it('replaces newlines in the summary with a space', async () => {
      fixture.result = { state: 'none', hub: null, parts: [], warnings: [] };
      fixture.plan = { hub: 'a\nb', drift: 'unstamped' };

      expect(await fixture.command.run('994', PLAN_DIR)).toEqual(output('fail', changed('a b')));
    });

    it('lets an error from the plan check bubble up', async () => {
      fixture.drift.check.and.rejectWith(new Error(`no plan.md in /repo/${PLAN_DIR}`));

      const error = await captureRejection(fixture.command.run('994', PLAN_DIR));

      expect(error.message).toEqual(`no plan.md in /repo/${PLAN_DIR}`);
    });

    it('lets a failed issue fetch bubble up', async () => {
      fixture.getIssue.and.rejectWith(new Error('could not fetch issue #994'));

      const error = await captureRejection(fixture.command.run('994', PLAN_DIR));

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
        const error = await captureRejection(fixture.command.run(...args));

        expect(error.message).toEqual(USAGE);
        expect(fixture.getIssue).not.toHaveBeenCalled();
      });
    });
  });

  describe('#inspect', () => {
    it('reports ok with the resolver and plan results', async () => {
      fixture.result = { state: 'ready', hub: HUB, parts: [], warnings: [] };
      fixture.plan = { hub: HUB, stamped: 'sha256:a', revision: 'sha256:a', drift: 'none' };

      expect(await fixture.command.inspect('994', PLAN_DIR)).toEqual({ verdict: 'ok', summary: '', result: fixture.result, plan: fixture.plan });
    });

    it('reports changed with the summary when the spec changed since planning', async () => {
      fixture.result = { state: 'ready', hub: HUB, parts: [], warnings: [] };
      fixture.plan = { hub: HUB, stamped: 'sha256:a', revision: 'sha256:b', drift: 'changed' };

      expect(await fixture.command.inspect('994', PLAN_DIR)).toEqual({ verdict: 'changed', summary: changed(HUB), result: fixture.result, plan: fixture.plan });
    });

    it('reports not_ready without reading the plan', async () => {
      fixture.result = {
        state: 'not_ready', reason: 'missing', hub: HUB, parts: [], missing_parts: [HUB],
        source_line: POINTER, warnings: [], evidence: { [HUB]: { history: 'none', commit: null, renamed_to: null, folded_into: [] } }
      };

      const inspection = await fixture.command.inspect('994', PLAN_DIR);

      expect(inspection.verdict).toEqual('not_ready');
      expect(inspection.summary).toMatch(/^spec not ready: missing at /);
      expect(inspection.plan).toBeNull();
      expect(fixture.drift.check).not.toHaveBeenCalled();
    });
  });
});
