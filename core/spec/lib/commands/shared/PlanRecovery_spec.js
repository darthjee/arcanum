import { mkdtemp, readdir, readFile, rm } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import PlanRecovery from '../../../../lib/commands/shared/PlanRecovery.js';
import SpecDrift from '../../../../lib/commands/shared/SpecDrift.js';
import GithubIssueService from '../../../../lib/services/GithubIssueService.js';
import DispatchFailure from '../../../../lib/utils/errors/DispatchFailure.js';
import FakeTty from '../../../support/dummies/FakeTty.js';
import {
  fallbackOptions, registerNoTtyOptionParity, ttyChoices
} from '../../../support/sharedExamples/noTtyOptionParity.js';
import { captureRejection } from '../../../support/utils/captureRejection.js';
import { createSpecRepo } from '../../../support/utils/specRepo.js';

const TOPIC = 'docs/agents/specs/my-topic';
const HUB = `${TOPIC}/specs.md`;
const PART_A = `${TOPIC}/a.md`;
const PART_B = `${TOPIC}/b.md`;
const HUB_CONTENT = '# Spec\n\n## Parts\n\n- [a](a.md)\n- [b](b.md)\n';
const POINTER = `**Spec hub:** [${HUB}](${HUB})`;
const OTHER_HUB = 'docs/agents/specs/other-topic.md';
const PLAN_DIR = 'docs/agents/plans/7-topic';
const USAGE = 'Usage: plan-recovery <repo_path> <issue_id> <plan_dir> [--diff | --restamp | --replan]';
const SUMMARY = `spec changed since planning: ${HUB}; run /plan-issue 7 to re-plan or re-stamp`;
const NO_BASELINE = 'no baseline: the plan was never committed\n';

/**
 * Join output lines, each newline-terminated.
 * @param {...string} lines - the lines.
 * @returns {string} the output.
 */
const output = (...lines) => lines.map((line) => `${line}\n`).join('');

/**
 * A plan file declaring `hub` and stamped with `revision`.
 * @param {(string|null)} hub - the hub, or null for a plan without a spec.
 * @param {string} revision - the stamp.
 * @returns {string} the content.
 */
const planContent = (hub, revision) => (hub
  ? `# Plan\n\nSpec: [My topic](${hub})\nSpec revision: \`${revision}\`\n\nThe plan body.\n`
  : '# Plan\n\nThe plan body.\n');

/**
 * An agent index file with a column-0 stamp and an indented one.
 * @param {string} revision - the stamp.
 * @returns {string} the content.
 */
const indexContent = (revision) => `# Node\n\nSpec revision: \`${revision}\`\n\n    Spec revision: \`${revision}\`\n`;

describe('PlanRecovery', () => {
  let repo;
  let body;
  let getIssue;
  let githubIssueService;
  let stderr;
  let stamp;

  /**
   * Run the command with a scripted terminal.
   * @param {object} setup - the run.
   * @param {string[]} [setup.answers] - the TTY answers.
   * @param {boolean} [setup.available] - whether the TTY opens.
   * @param {string[]} setup.args - the arguments after the repo path.
   * @param {object} [setup.deps] - extra collaborators.
   * @returns {Promise<{stdout: string, code: number, tty: FakeTty}>} the outcome.
   */
  const call = async ({ answers = [], available = true, args, deps = {} }) => {
    const tty = new FakeTty({ answers, available });
    const command = new PlanRecovery({ repoPath: repo.repoPath }, { githubIssueService, tty, stderr, ...deps });

    try {
      return { stdout: await command.run(...args), code: 0, tty };
    } catch (error) {
      if (error instanceof DispatchFailure) {
        return { stdout: error.stdout, code: error.exitCode, tty };
      }

      throw error;
    }
  };

  /**
   * Run `plan-recovery 7 <PLAN_DIR> ...` with answers on the TTY.
   * @param {string[]} answers - the TTY answers.
   * @param {...string} flags - the flags.
   * @returns {Promise<object>} the outcome.
   */
  const menu = (answers, ...flags) => call({ answers, args: ['7', PLAN_DIR, ...flags] });

  /**
   * Run without a TTY.
   * @param {...string} flags - the flags.
   * @returns {Promise<object>} the outcome.
   */
  const noTty = (...flags) => call({ available: false, args: ['7', PLAN_DIR, ...flags] });

  /**
   * The current revision of a hub, as `spec-drift --stamp` prints it.
   * @param {string} hub - the hub.
   * @returns {Promise<string>} the revision.
   */
  const revisionOf = async (hub) => (await new SpecDrift({ repoPath: repo.repoPath }).run('--stamp', hub))
    .trim().replace('REVISION=', '');

  /**
   * Write and commit the plan.
   * @param {(string|null)} hub - the hub the plan declares.
   * @returns {Promise<void>} resolves once committed.
   */
  const commitPlan = async (hub = HUB) => {
    await repo.write(`${PLAN_DIR}/plan.md`, planContent(hub, stamp));
    await repo.write(`${PLAN_DIR}/node.md`, indexContent(stamp));
    await repo.write(`${PLAN_DIR}/node/01-step.md`, `Spec revision: \`${stamp}\`\n`);
    await repo.commit('plan');
  };

  /**
   * Read a repo file.
   * @param {string} file - the repo-relative path.
   * @returns {Promise<string>} its content.
   */
  const read = (file) => readFile(path.join(repo.repoPath, file), 'utf8');

  const changeSpec = () => repo.write(PART_A, '# a\n\nChanged content.\n');

  beforeEach(async () => {
    repo = await createSpecRepo();
    body = POINTER;
    stderr = jasmine.createSpyObj('stderr', ['write']);
    getIssue = jasmine.createSpy('getIssue').and.callFake(async () => ({ body }));
    githubIssueService = new GithubIssueService();
    spyOn(githubIssueService, 'issueClient').and.returnValue({ getIssue });

    await repo.write(HUB, HUB_CONTENT);
    await repo.write(PART_A);
    await repo.write(PART_B);
    await repo.commit('add spec');
    stamp = await revisionOf(HUB);
  });

  afterEach(async () => {
    await repo.cleanup();
  });

  describe('when the plan is not stale', () => {
    beforeEach(async () => {
      await commitPlan();
    });

    it('prints STALE=false without prompting', async () => {
      const { stdout, code, tty } = await menu([]);

      expect(stdout).toEqual(output('STALE=false'));
      expect(code).toEqual(0);
      expect(tty.questions).toEqual([]);
      expect(tty.output).toEqual('');
    });

    it('prints nothing for --diff', async () => {
      expect(await menu([], '--diff')).toEqual(jasmine.objectContaining({ stdout: '', code: 0 }));
    });

    ['--restamp', '--replan'].forEach((flag) => {
      it(`rejects ${flag} with exit 2, the reason on stderr`, async () => {
        const { stdout, code } = await noTty(flag);

        expect(code).toEqual(2);
        expect(stdout).toEqual(output(`REJECTED=${flag} does not apply: the plan is not stale`));
        expect(stderr.write).toHaveBeenCalledWith(`arcanum: ${flag} does not apply: the plan is not stale\n`);
        expect(await read(`${PLAN_DIR}/plan.md`)).toEqual(planContent(HUB, stamp));
      });
    });

    it('is not stale when the spec is not ready (the spec dialogue handles it)', async () => {
      await repo.git('rm', '--quiet', PART_B);
      await repo.commit('delete b');

      expect((await menu([])).stdout).toEqual(output('STALE=false'));
    });
  });

  describe('the kind of staleness and the options', () => {
    [
      ['row 3: the issue declares no spec', async () => {
        body = '## Context';
        await commitPlan();
      }, 'hub'],
      ['row 4: the plan names no spec', () => commitPlan(null), 'hub'],
      ['row 5: the plan names another hub', async () => {
        await repo.write(OTHER_HUB, '# Other\n');
        await repo.commit('other');
        await commitPlan(OTHER_HUB);
      }, 'hub'],
      ['row 6c: the revision changed', async () => {
        await commitPlan();
        await changeSpec();
      }, 'revision']
    ].forEach(([title, setup, kind]) => {
      it(`maps ${title} to KIND=${kind}`, async () => {
        await setup();

        const { stdout, code } = await noTty();
        const options = kind === 'revision' ? ['replan', 'restamp', 'keep', 'chat'] : ['replan', 'keep', 'chat'];

        expect(code).toEqual(4);
        expect(stdout).toMatch(new RegExp(`^STALE=true\nKIND=${kind}\nFALLBACK=chat\nMESSAGE=spec changed since planning: `));
        expect(fallbackOptions(stdout)).toEqual(options);
      });
    });

    it('maps row 6d (same hub, missing) to KIND=hub', async () => {
      await commitPlan();

      const preflight = {
        inspect: jasmine.createSpy('inspect').and.resolveTo({
          verdict: 'changed',
          summary: SUMMARY,
          result: { state: 'ready', hub: HUB, parts: [], warnings: [] },
          plan: { hub: HUB, stamped: stamp, drift: 'missing' }
        })
      };

      const { stdout, code } = await call({ available: false, args: ['7', PLAN_DIR], deps: { preflight } });

      expect(code).toEqual(4);
      expect(stdout).toContain('KIND=hub\n');
      expect(fallbackOptions(stdout)).toEqual(['replan', 'keep', 'chat']);
      expect(preflight.inspect).toHaveBeenCalledWith('7', PLAN_DIR);
    });
  });

  describe('without a TTY', () => {
    beforeEach(async () => {
      await commitPlan();
      await changeSpec();
    });

    it('exits 4 with the fallback lines', async () => {
      const revision = await revisionOf(HUB);

      expect(await noTty()).toEqual(jasmine.objectContaining({
        code: 4,
        stdout: output(
          'STALE=true',
          'KIND=revision',
          'FALLBACK=chat',
          `MESSAGE=${SUMMARY}`,
          `MESSAGE=the spec at ${HUB} changed since the plan was stamped (${stamp} -> ${revision})`,
          'OPTION=replan',
          'OPTION=restamp',
          'OPTION=keep',
          'OPTION=chat'
        )
      }));
    });

    it('honours ARCANUM_TTY_DEVICE: a missing device is no TTY', async () => {
      const command = new PlanRecovery(
        { repoPath: repo.repoPath },
        { githubIssueService, stderr, env: { ARCANUM_TTY_DEVICE: path.join(repo.rootPath, 'missing-tty') } }
      );
      const error = await captureRejection(command.run('7', PLAN_DIR));

      expect(error).toEqual(jasmine.any(DispatchFailure));
      expect(error.exitCode).toEqual(4);
      expect(error.stdout).toContain('FALLBACK=chat\n');
    });

    it('does not change the plan', async () => {
      await noTty();

      expect(await read(`${PLAN_DIR}/plan.md`)).toEqual(planContent(HUB, stamp));
    });
  });

  describe('with a TTY', () => {
    beforeEach(async () => {
      await commitPlan();
      await changeSpec();
    });

    it('shows the summary, the spec diff and the menu', async () => {
      const { tty } = await menu(['keep']);

      expect(tty.output).toContain(SUMMARY);
      expect(tty.output).toContain('+Changed content.');
      expect(tty.output).toContain(`--- a/${PART_A}`);
      expect(ttyChoices(tty.output)).toEqual(['replan', 'restamp', 'keep', 'chat']);
    });

    it('gives CHOICE=keep and leaves the plan untouched', async () => {
      const { stdout, code } = await menu(['keep']);

      expect(stdout).toEqual(output('STALE=true', 'KIND=revision', 'CHOICE=keep'));
      expect(code).toEqual(0);
      expect(await read(`${PLAN_DIR}/plan.md`)).toEqual(planContent(HUB, stamp));
    });

    it('re-asks on an unknown answer', async () => {
      const { stdout, tty } = await menu(['nonsense', '9', '3']);

      expect(stdout).toEqual(output('STALE=true', 'KIND=revision', 'CHOICE=keep'));
      expect(tty.questions.length).toEqual(3);
    });

    it('gives CHOICE=keep at EOF', async () => {
      expect((await menu([])).stdout).toEqual(output('STALE=true', 'KIND=revision', 'CHOICE=keep'));
    });

    it('gives CHOICE=keep when the TTY fails mid-prompt, and closes it', async () => {
      const tty = new FakeTty();

      tty.ask = () => {
        throw new Error('EIO');
      };
      tty.write = () => {
        throw new Error('EIO');
      };

      const command = new PlanRecovery({ repoPath: repo.repoPath }, { githubIssueService, tty, stderr });

      expect(await command.run('7', PLAN_DIR)).toEqual(output('STALE=true', 'KIND=revision', 'CHOICE=keep'));
      expect(tty.closed).toBeTrue();
    });

    it('exits 3 on chat', async () => {
      const { stdout, code, tty } = await menu(['chat']);

      expect(code).toEqual(3);
      expect(stdout).toEqual(output('STALE=true', 'KIND=revision', 'CHOICE=chat'));
      expect(tty.closed).toBeTrue();
    });

    it('re-stamps on restamp', async () => {
      const revision = await revisionOf(HUB);
      const { stdout, code } = await menu(['restamp']);

      expect(code).toEqual(0);
      expect(stdout).toEqual(output(
        'STALE=true', 'KIND=revision', 'CHOICE=restamp',
        `RESTAMPED=${PLAN_DIR}/node.md`, `RESTAMPED=${PLAN_DIR}/plan.md`, `REVISION=${revision}`
      ));
    });

    it('re-plans on replan (by number)', async () => {
      const { stdout } = await menu(['1']);

      expect(stdout).toEqual(output('STALE=true', 'KIND=revision', 'CHOICE=replan', `REMOVED=${PLAN_DIR}`));
      expect(await readdir(path.join(repo.repoPath, PLAN_DIR))).toEqual([]);
    });

    it('honours ARCANUM_TTY_DEVICE: an empty device is a dismissal', async () => {
      const command = new PlanRecovery(
        { repoPath: repo.repoPath }, { githubIssueService, stderr, env: { ARCANUM_TTY_DEVICE: '/dev/null' } }
      );

      expect(await command.run('7', PLAN_DIR)).toEqual(output('STALE=true', 'KIND=revision', 'CHOICE=keep'));
    });

    describe('the options match the no-TTY fallback', () => {
      registerNoTtyOptionParity([
        {
          name: 'revision',
          tty: async () => ttyChoices((await menu(['keep'])).tty.output),
          fallback: async () => fallbackOptions((await noTty()).stdout)
        },
        {
          name: 'hub',
          tty: async () => {
            body = '## Context';

            return ttyChoices((await menu(['keep'])).tty.output);
          },
          fallback: async () => {
            body = '## Context';

            return fallbackOptions((await noTty()).stdout);
          }
        }
      ]);
    });
  });

  describe('--restamp', () => {
    let revision;

    beforeEach(async () => {
      await commitPlan();
      await changeSpec();
      revision = await revisionOf(HUB);
    });

    it('rewrites only the column-0 stamps of the top-level files', async () => {
      const { stdout, code } = await noTty('--restamp');

      expect(code).toEqual(0);
      expect(stdout).toEqual(output(
        'STALE=true', 'KIND=revision', 'CHOICE=restamp',
        `RESTAMPED=${PLAN_DIR}/node.md`, `RESTAMPED=${PLAN_DIR}/plan.md`, `REVISION=${revision}`
      ));
      expect(await read(`${PLAN_DIR}/plan.md`)).toEqual(planContent(HUB, revision));
      expect(await read(`${PLAN_DIR}/node.md`))
        .toEqual(`# Node\n\nSpec revision: \`${revision}\`\n\n    Spec revision: \`${stamp}\`\n`);
      expect(await read(`${PLAN_DIR}/node/01-step.md`)).toEqual(`Spec revision: \`${stamp}\`\n`);
    });

    it('leaves the plan without drift', async () => {
      await noTty('--restamp');

      expect((await new SpecDrift({ repoPath: repo.repoPath }).check(PLAN_DIR)).drift).toEqual('none');
    });

    it('accepts a plan directory with a trailing slash', async () => {
      const { stdout } = await call({ available: false, args: ['7', `${PLAN_DIR}/`, '--restamp'] });

      expect(stdout).toContain(`RESTAMPED=${PLAN_DIR}/plan.md\n`);
    });

    it('fails when the plan still drifts afterwards', async () => {
      const drift = new SpecDrift({ repoPath: repo.repoPath });
      const check = drift.check.bind(drift);
      let calls = 0;

      spyOn(drift, 'check').and.callFake(async (dir) => {
        calls += 1;

        return calls === 1 ? check(dir) : { hub: HUB, drift: 'changed' };
      });

      const error = await captureRejection(call({ available: false, args: ['7', PLAN_DIR, '--restamp'], deps: { drift } }));

      expect(error.message).toEqual(`the plan in ${PLAN_DIR} still drifts after re-stamping (changed)`);
    });
  });

  describe('--restamp for KIND=hub', () => {
    it('is rejected with exit 2 and changes nothing', async () => {
      body = '## Context';
      await commitPlan();

      const { stdout, code } = await noTty('--restamp');

      expect(code).toEqual(2);
      expect(stdout).toEqual(output('REJECTED=--restamp does not apply: the plan is stale for a hub change'));
      expect(await read(`${PLAN_DIR}/plan.md`)).toEqual(planContent(HUB, stamp));
    });
  });

  describe('--replan', () => {
    it('empties the plan directory and keeps it', async () => {
      body = '## Context';
      await commitPlan();

      const { stdout, code } = await noTty('--replan');

      expect(code).toEqual(0);
      expect(stdout).toEqual(output('STALE=true', 'KIND=hub', 'CHOICE=replan', `REMOVED=${PLAN_DIR}`));
      expect(await readdir(path.join(repo.repoPath, PLAN_DIR))).toEqual([]);
    });
  });

  describe('--diff', () => {
    it('prints the raw diff of the spec since the plan was committed, uncommitted edits included', async () => {
      await commitPlan();
      await changeSpec();

      const { stdout, code } = await noTty('--diff');

      expect(code).toEqual(0);
      expect(stdout).toMatch(new RegExp(`^diff --git a/${PART_A} b/${PART_A}\n`));
      expect(stdout).toContain('+Changed content.\n');
    });

    it('covers changes committed after the plan', async () => {
      await commitPlan();
      await repo.write(HUB, `${HUB_CONTENT}\nA new note.\n`);
      await repo.commit('edit hub');

      const { stdout } = await noTty('--diff');

      expect(stdout).toContain(`diff --git a/${HUB} b/${HUB}\n`);
      expect(stdout).toContain('+A new note.\n');
    });

    it('includes the plan\'s hub when it differs from the issue\'s', async () => {
      await repo.write(OTHER_HUB, '# Other\n');
      await repo.commit('other');
      await commitPlan(OTHER_HUB);
      await repo.write(OTHER_HUB, '# Other\n\nEdited.\n');

      const { stdout } = await noTty('--diff');

      expect(stdout).toContain(`diff --git a/${OTHER_HUB} b/${OTHER_HUB}\n`);
    });

    it('prints the no-baseline line when the plan was never committed', async () => {
      await repo.write(`${PLAN_DIR}/plan.md`, planContent(HUB, stamp));
      await changeSpec();

      expect((await noTty('--diff')).stdout).toEqual(NO_BASELINE);
    });

    it('shows the no-baseline line on the TTY too', async () => {
      await repo.write(`${PLAN_DIR}/plan.md`, planContent(HUB, stamp));
      await changeSpec();

      expect((await menu(['keep'])).tty.output).toContain(NO_BASELINE);
    });

    it('prints nothing when there is no spec file to compare', async () => {
      await commitPlan();

      const preflight = {
        inspect: jasmine.createSpy('inspect').and.resolveTo({
          verdict: 'changed',
          summary: SUMMARY,
          result: { state: 'none', hub: null, parts: [], warnings: [] },
          plan: { hub: 'docs/agents/specs/gone.md', drift: 'missing' }
        })
      };

      const { stdout, code } = await call({ available: false, args: ['7', PLAN_DIR, '--diff'], deps: { preflight } });

      expect(code).toEqual(0);
      expect(stdout).toEqual('');
    });
  });

  describe('errors', () => {
    it('fails when the plan directory has no plan.md', async () => {
      const error = await captureRejection(noTty());

      expect(error.message).toContain('no plan.md in ');
    });

    [
      ['no arguments', []],
      ['a non-numeric issue id', ['abc', PLAN_DIR]],
      ['no plan dir', ['7']],
      ['an empty plan dir', ['7', '']],
      ['a plan dir starting with a dash', ['7', '--diff']],
      ['two action flags', ['7', PLAN_DIR, '--restamp', '--replan']]
    ].forEach(([title, args]) => {
      it(`prints usage for ${title}`, async () => {
        const error = await captureRejection(call({ args }));

        expect(error.message).toEqual(USAGE);
        expect(getIssue).not.toHaveBeenCalled();
      });
    });

    it('rejects an unknown flag', async () => {
      const error = await captureRejection(call({ args: ['7', PLAN_DIR, '--force'] }));

      expect(error.message).toEqual(`unknown argument '--force'\n${USAGE}`);
    });

    describe('plan directories outside the repository', () => {
      let outside;

      beforeEach(async () => {
        outside = await mkdtemp(path.join(os.tmpdir(), 'arcanum-core-plan-recovery-outside-'));
      });

      afterEach(async () => {
        await rm(outside, { recursive: true, force: true });
      });

      ['..', '../elsewhere', '.', '/', 'outside'].forEach((dir) => {
        it(`rejects ${dir}`, async () => {
          const planDir = dir === 'outside' ? outside : dir;
          const error = await captureRejection(call({ args: ['7', planDir, '--replan'] }));

          expect(error.message).toEqual(
            `the plan directory must be a repo-relative path inside the repository: ${planDir}`
          );
          expect(getIssue).not.toHaveBeenCalled();
        });
      });
    });

    it('lets a failed issue fetch bubble up', async () => {
      await commitPlan();
      getIssue.and.rejectWith(new Error('could not fetch issue #7'));

      const error = await captureRejection(noTty());

      expect(error.message).toEqual('could not fetch issue #7');
    });
  });
});
