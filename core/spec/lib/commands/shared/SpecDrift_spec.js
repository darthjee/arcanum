import { rm } from 'node:fs/promises';
import path from 'node:path';
import SpecDrift from '../../../../lib/commands/shared/SpecDrift.js';
import { captureRejection } from '../../../support/utils/captureRejection.js';
import { createSpecRepo } from '../../../support/utils/specRepo.js';

const TOPIC = 'docs/agents/specs/my-topic';
const HUB = `${TOPIC}/specs.md`;
const PART_A = `${TOPIC}/a.md`;
const PART_B = `${TOPIC}/b.md`;
const HUB_CONTENT = '# Spec\n\n## Parts\n\n- [a](a.md)\n- [b](b.md)\n';
const PLAN_DIR = 'docs/agents/plans/1-topic';
const SPEC_LINE = `Spec: [My topic](${HUB})`;

/**
 * Join output lines, each newline-terminated.
 * @param {...string} lines - the lines.
 * @returns {string} the output.
 */
const output = (...lines) => lines.map((line) => `${line}\n`).join('');

describe('SpecDrift', () => {
  let repo;
  let command;

  /**
   * Parse `KEY=value` output into an object.
   * @param {string} out - the command output.
   * @returns {object} the pairs.
   */
  const parse = (out) => Object.fromEntries(out.trim().split('\n').map((line) => {
    const index = line.indexOf('=');

    return [line.slice(0, index), line.slice(index + 1)];
  }));

  /**
   * Write a plan.md whose Spec: line is optionally followed by a stamp.
   * @param {object} [options] - the plan options.
   * @param {boolean} [options.spec] - include the `Spec:` line.
   * @param {string} [options.revision] - the stamped revision.
   */
  const writePlan = async ({ spec = true, revision = null } = {}) => {
    const lines = ['# Plan: Topic', ''];

    if (spec) {
      lines.push(SPEC_LINE);
    }

    if (revision) {
      lines.push(`Spec revision: \`${revision}\``);
    }

    await repo.write(`${PLAN_DIR}/plan.md`, `${lines.join('\n')}\n`);
  };

  const remove = (file) => rm(path.join(repo.repoPath, file));

  const stampRevision = async () => parse(await command.run('--stamp', HUB)).REVISION;

  beforeEach(async () => {
    repo = await createSpecRepo();
    command = new SpecDrift({ repoPath: repo.repoPath });
    await repo.write(HUB, HUB_CONTENT);
    await repo.write(PART_A);
    await repo.write(PART_B);
  });

  afterEach(async () => {
    await repo.cleanup();
  });

  describe('check mode', () => {
    it('reports no_spec for a plan without a Spec: line', async () => {
      await writePlan({ spec: false });

      expect(await command.run(PLAN_DIR)).toEqual(
        output('PLAN_SPEC=', 'PLAN_REVISION=', 'CURRENT_REVISION=', 'DRIFT=no_spec')
      );
    });

    it('reports unstamped with the current revision filled', async () => {
      await writePlan();
      const revision = await stampRevision();

      expect(await command.run(PLAN_DIR)).toEqual(
        output(`PLAN_SPEC=${HUB}`, 'PLAN_REVISION=', `CURRENT_REVISION=${revision}`, 'DRIFT=unstamped')
      );
    });

    it('reports none when the stamp is current', async () => {
      const revision = await stampRevision();

      await writePlan({ revision });

      expect(await command.run(PLAN_DIR)).toEqual(
        output(`PLAN_SPEC=${HUB}`, `PLAN_REVISION=${revision}`, `CURRENT_REVISION=${revision}`, 'DRIFT=none')
      );
    });

    it('reports changed after a part is edited', async () => {
      const revision = await stampRevision();

      await writePlan({ revision });
      await repo.write(PART_A, 'edited\n');

      const result = parse(await command.run(PLAN_DIR));

      expect(result.DRIFT).toBe('changed');
      expect(result.PLAN_REVISION).toBe(revision);
      expect(result.CURRENT_REVISION).not.toBe(revision);
    });

    it('reports missing when the hub is deleted', async () => {
      const revision = await stampRevision();

      await writePlan({ revision });
      await remove(HUB);

      expect(await command.run(PLAN_DIR)).toEqual(
        output(`PLAN_SPEC=${HUB}`, `PLAN_REVISION=${revision}`, 'CURRENT_REVISION=', 'DRIFT=missing')
      );
    });

    it('reports missing when a part is deleted (partial)', async () => {
      const revision = await stampRevision();

      await writePlan({ revision });
      await remove(PART_B);

      expect(parse(await command.run(PLAN_DIR))).toEqual({
        PLAN_SPEC: HUB, PLAN_REVISION: revision, CURRENT_REVISION: '', DRIFT: 'missing'
      });
    });

    it('prefers missing over unstamped', async () => {
      await writePlan();
      await remove(HUB);

      expect(parse(await command.run(PLAN_DIR)).DRIFT).toBe('missing');
    });

    it('reads the Spec: line from another file when plan.md has none (Case A2)', async () => {
      const revision = await stampRevision();

      await writePlan({ spec: false });
      await repo.write(`${PLAN_DIR}/node.md`, `# Node\n\n${SPEC_LINE}\nSpec revision: \`${revision}\`\n`);

      expect(parse(await command.run(PLAN_DIR))).toEqual({
        PLAN_SPEC: HUB, PLAN_REVISION: revision, CURRENT_REVISION: revision, DRIFT: 'none'
      });
    });

    it('accepts an absolute plan directory', async () => {
      await writePlan({ spec: false });

      expect(parse(await command.run(`${repo.repoPath}/${PLAN_DIR}`)).DRIFT).toBe('no_spec');
    });

    it('ignores a Spec: line that is not at column 0', async () => {
      await repo.write(`${PLAN_DIR}/plan.md`, `# Plan\n\n  ${SPEC_LINE}\n`);

      expect(parse(await command.run(PLAN_DIR)).DRIFT).toBe('no_spec');
    });

    it('fails when the plan directory has no plan.md', async () => {
      const error = await captureRejection(command.run('docs/agents/plans/nope'));

      expect(error.message).toContain('no plan.md');
    });

    it('fails when the hub path is outside the allowlist', async () => {
      await repo.write(`${PLAN_DIR}/plan.md`, '# Plan\n\nSpec: [x](docs/agents/specs/../x.md)\n');

      const error = await captureRejection(command.run(PLAN_DIR));

      expect(error.message).toBe('the hub path "docs/agents/specs/../x.md" is not allowed');
    });

    it('fails when the hub is invalid', async () => {
      const resolver = { explain: async () => ({ result: { state: 'not_ready', reason: 'invalid' }, invalidDetail: 'bad hub' }) };

      await writePlan();

      const error = await captureRejection(new SpecDrift({ repoPath: repo.repoPath }, { resolver }).run(PLAN_DIR));

      expect(error.message).toContain('bad hub');
    });
  });

  describe('stamp mode', () => {
    const specLine = async (hub) => (await command.run('--stamp', hub)).split('\n')[1];

    it('prints the revision, then the Spec line, of a ready hub', async () => {
      expect(await command.run('--stamp', HUB))
        .toMatch(/^REVISION=sha256:[0-9a-f]{64}\nSPEC_LINE=Spec: \[Spec\]\(docs\/agents\/specs\/my-topic\/specs\.md\)\n$/);
    });

    it('drops the leading "Spec: " and the brackets of the title', async () => {
      await repo.write(HUB, '```\n# Fenced\n```\n\n# Spec: My [new] topic\r\n\n# Later\n');

      expect(await specLine(HUB)).toBe(`SPEC_LINE=Spec: [My new topic](${HUB})`);
    });

    it('falls back to the topic slug when there is no H1', async () => {
      await repo.write(HUB, '## Only a section\n');

      expect(await specLine(HUB)).toBe(`SPEC_LINE=Spec: [my-topic](${HUB})`);
    });

    it('falls back to the slug of a single-file hub with an empty title', async () => {
      const hub = 'docs/agents/specs/single.md';

      await repo.write(hub, '# Spec: []\n');

      expect(await specLine(hub)).toBe(`SPEC_LINE=Spec: [single](${hub})`);
    });

    it('equals CURRENT_REVISION from check mode', async () => {
      await writePlan();

      expect(await stampRevision()).toBe(parse(await command.run(PLAN_DIR)).CURRENT_REVISION);
    });

    it('fails for a missing hub', async () => {
      const error = await captureRejection(command.run('--stamp', `${TOPIC}-gone/specs.md`));

      expect(error.message).toBe(`the spec at ${TOPIC}-gone/specs.md is not ready (missing)`);
    });

    it('fails for a hub path outside the allowlist', async () => {
      const error = await captureRejection(command.run('--stamp', 'docs/agents/specs/../x.md'));

      expect(error.message).toContain('is not allowed');
    });
  });

  describe('usage', () => {
    it('fails without arguments', async () => {
      const error = await captureRejection(command.run());

      expect(error.message).toContain('Usage: spec-drift');
    });

    it('fails for --stamp without a hub', async () => {
      expect((await captureRejection(command.run('--stamp'))).message).toContain('Usage: spec-drift');
    });

    it('fails for an unknown flag', async () => {
      expect((await captureRejection(command.run('--bogus'))).message).toContain('Usage: spec-drift');
    });

    it('fails for too many arguments', async () => {
      expect((await captureRejection(command.run(PLAN_DIR, 'extra'))).message).toContain('Usage: spec-drift');
    });
  });
});
