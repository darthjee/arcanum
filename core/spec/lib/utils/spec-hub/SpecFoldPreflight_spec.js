import { rm, symlink } from 'node:fs/promises';
import path from 'node:path';
import SpecFoldPreflight from '../../../../lib/utils/spec-hub/SpecFoldPreflight.js';
import { captureRejection } from '../../../support/utils/captureRejection.js';
import { createSpecRepo } from '../../../support/utils/specRepo.js';

const TOPIC = 'docs/agents/specs/my-topic';
const HUB = `${TOPIC}/specs.md`;
const SINGLE = 'docs/agents/specs/small.md';
const FOLD_ISSUE = '50';
const POINTER = (hub) => `**Spec hub:** [${hub}](${hub})`;

/**
 * @param {object} [options] - the hub's fields.
 * @param {string} [options.status] - the Status value; `null` omits it.
 * @param {string} [options.foldedBy] - the Folded by value; `null` omits it.
 * @param {string[]} [options.rows] - the fold map rows.
 * @param {string[]} [options.parts] - the listed part names.
 * @returns {string} the hub text.
 */
const hubText = ({
  status = 'Implementing', foldedBy = `#${FOLD_ISSUE}`, rows = null, parts = ['a.md']
} = {}) => [
  '# Spec',
  '',
  ...(status === null ? [] : [`- **Status:** ${status}`]),
  '- **Origin:** #1',
  ...(foldedBy === null ? [] : [`- **Folded by:** ${foldedBy}`]),
  '',
  '## Goal',
  '',
  '## Parts',
  '',
  ...parts.map((part) => `- [${part}](${part})`),
  '',
  '## Fold map',
  '',
  '| Part / section | Destination |',
  '| --- | --- |',
  ...(rows ?? ['| hub: Goal | `drop` |', ...parts.map((part) => `| \`${part}\` | \`docs/agents/a.md\` |`)])
].join('\n') + '\n';

describe('SpecFoldPreflight', () => {
  let repo;
  let issues;
  let preflight;

  /**
   * Write the clean directory spec and commit it on the base ref.
   * @param {object} [options] - the hub options.
   * @param {boolean} [options.commit] - whether to commit.
   * @returns {Promise<void>} resolves once written.
   */
  const addSpec = async (options = {}) => {
    await repo.write(HUB, hubText(options));
    await repo.write(`${TOPIC}/a.md`, '# A\n\n## One\n');
    await repo.commit('add spec');
  };

  /**
   * @param {string} [hub] - the hub path.
   * @returns {Promise<Array<{check: string, detail: string}>>} the failures.
   */
  const check = (hub = HUB) => preflight.check(hub, FOLD_ISSUE);

  /**
   * @param {string} [hub] - the hub path.
   * @returns {Promise<string[]>} the failures as `check: detail`.
   */
  const failures = async (hub) => (await check(hub)).map(({ check: name, detail }) => `${name}: ${detail}`);

  beforeEach(async () => {
    repo = await createSpecRepo();
    issues = [];
    preflight = new SpecFoldPreflight({
      repoPath: repo.repoPath,
      repoConfig: { getSafeBranch: async () => 'main' },
      issueClient: { listOpenIssues: async () => issues }
    });
  });

  afterEach(async () => {
    await repo.cleanup();
  });

  describe('a clean spec', () => {
    it('passes for a directory hub', async () => {
      await addSpec();

      expect(await check()).toEqual([]);
    });

    it('passes for a single-file hub', async () => {
      await repo.write(SINGLE, hubText({ parts: [], rows: ['| hub: Goal | `docs/agents/new-doc.md` |'] }));
      await repo.commit('add small spec');

      expect(await check(SINGLE)).toEqual([]);
    });

    it('reads the base ref, so deleted working tree spec files still pass', async () => {
      await addSpec();
      await rm(path.join(repo.repoPath, TOPIC), { recursive: true });

      expect(await check()).toEqual([]);
    });
  });

  describe('open-pointers', () => {
    beforeEach(addSpec);

    it('refuses while another open issue carries the pointer', async () => {
      issues = [
        { number: 7, title: 'Enhance\nit', body: `Intro\n\n${POINTER(HUB)}\n`, labels: [] },
        { number: 9, title: 'Other', body: POINTER('docs/agents/specs/other.md'), labels: [] }
      ];

      expect(await failures()).toEqual(['open-pointers: #7 Enhance it']);
    });

    it('lists every holder', async () => {
      issues = [
        { number: 7, title: 'A', body: POINTER(HUB), labels: [] },
        { number: 8, title: 'B', body: POINTER(HUB), labels: [{ name: 'bug' }] }
      ];

      expect(await failures()).toEqual(['open-pointers: #7 A, #8 B']);
    });

    it('excludes the fold issue itself, Epic issues and issues without a pointer', async () => {
      issues = [
        { number: 50, title: 'Fold', body: POINTER(HUB), labels: [] },
        { number: 8, title: 'Epic', body: POINTER(HUB), labels: [{ name: 'Epic' }] },
        { number: 9, title: 'Plain', body: 'no pointer', labels: [] },
        { number: 10, title: 'Null body', body: null, labels: [] }
      ];

      expect(await check()).toEqual([]);
    });
  });

  describe('complete-map', () => {
    it('reports an unmapped part, hub section and part section', async () => {
      await repo.write(HUB, hubText({ rows: ['| `a.md`: Other | `drop` |'] }));
      await repo.write(`${TOPIC}/a.md`, '# A\n\n## One\n\n## Other\n');
      await repo.commit('add spec');

      expect(await failures()).toEqual([
        'complete-map: hub section "Goal" has no fold map row, section "One" of part a.md has no fold map row'
      ]);
    });

    it('reports an unmapped part', async () => {
      await addSpec({ rows: ['| hub: Goal | `drop` |'] });

      expect(await failures()).toEqual(['complete-map: part a.md has no fold map row']);
    });
  });

  describe('listed-files', () => {
    it('reports a file that is not listed', async () => {
      await addSpec();
      await repo.write(`${TOPIC}/extra.md`);
      await repo.write(`${TOPIC}/sub/deep.md`);
      await repo.commit('extras');

      expect(await failures()).toEqual([`listed-files: ${TOPIC}/extra.md, ${TOPIC}/sub/deep.md`]);
    });

    it('reports a symlink even when it is listed', async () => {
      await addSpec();
      await symlink('a.md', path.join(repo.repoPath, TOPIC, 'link.md'));
      await repo.write(HUB, hubText({ parts: ['a.md', 'link.md'] }));
      await repo.commit('symlink');

      expect(await failures()).toEqual([`listed-files: ${TOPIC}/link.md (symlink)`]);
    });

    it('reports a listed part that the base ref lacks', async () => {
      await repo.write(HUB, hubText({ parts: ['a.md', 'gone.md'] }));
      await repo.write(`${TOPIC}/a.md`, '# A\n\n## One\n');
      await repo.commit('add spec');

      expect(await failures()).toEqual(['listed-files: missing: gone.md']);
    });

    it('reports a part link that is not allowed', async () => {
      await repo.write(HUB, hubText({ parts: ['a.md', '../escape.md'], rows: ['| hub: Goal | `drop` |', '| `a.md` | `drop` |', '| `../escape.md` | `drop` |'] }));
      await repo.write(`${TOPIC}/a.md`, '# A\n');
      await repo.commit('add spec');

      expect(await failures()).toEqual(['listed-files: not allowed: ../escape.md']);
    });
  });

  describe('destinations', () => {
    const refused = async (destination) => {
      await addSpec({ rows: ['| hub: Goal | `drop` |', `| \`a.md\` | ${destination} |`] });

      return failures();
    };

    it('refuses a path outside docs/agents', async () => {
      expect(await refused('`README.md`')).toEqual(['destinations: README.md (it is not under docs/agents/)']);
    });

    it('refuses a .. segment', async () => {
      expect(await refused('`docs/agents/../x.md`')).toEqual(['destinations: docs/agents/../x.md (it has a ".." segment)']);
    });

    it('refuses an absolute path', async () => {
      expect(await refused('`/docs/agents/x.md`')).toEqual(['destinations: /docs/agents/x.md (it is an absolute path)']);
    });

    it('refuses a path inside docs/agents/specs', async () => {
      expect(await refused('`docs/agents/specs/x.md` and `docs/agents/ok.md`')).toEqual([
        'destinations: docs/agents/specs/x.md (it is inside docs/agents/specs/, which the fold removes)'
      ]);
    });

    it('accepts a destination that does not exist yet', async () => {
      expect(await refused('`docs/agents/brand-new.md` (created by the fold)')).toEqual([]);
    });
  });

  describe('status', () => {
    for (const status of ['Ready', 'Implementing']) {
      it(`accepts ${status}`, async () => {
        await addSpec({ status });

        expect(await failures()).toEqual([]);
      });
    }

    for (const status of ['Drafting', 'nonsense']) {
      it(`refuses ${status}`, async () => {
        await addSpec({ status });

        expect(await failures()).toEqual([`status: Status is ${status}; only Ready or Implementing can be folded`]);
      });
    }

    it('refuses a missing Status', async () => {
      await addSpec({ status: null });

      expect(await failures()).toEqual(['status: Status is missing; only Ready or Implementing can be folded']);
    });
  });

  describe('fold-issue', () => {
    it('refuses a missing Folded by', async () => {
      await addSpec({ foldedBy: null });

      expect(await failures()).toEqual(['fold-issue: Folded by is missing']);
    });

    it('refuses a different fold issue', async () => {
      await addSpec({ foldedBy: '#51' });

      expect(await failures()).toEqual(['fold-issue: Folded by names #51, not #50']);
    });
  });

  describe('several failures', () => {
    it('reports every failure in check order', async () => {
      await addSpec({ status: 'Drafting', foldedBy: '#51', rows: ['| hub: Goal | `README.md` |'] });
      issues = [{ number: 7, title: 'A', body: POINTER(HUB), labels: [] }];

      expect(await failures()).toEqual([
        'open-pointers: #7 A',
        'complete-map: part a.md has no fold map row',
        'destinations: README.md (it is not under docs/agents/)',
        'status: Status is Drafting; only Ready or Implementing can be folded',
        'fold-issue: Folded by names #51, not #50'
      ]);
    });
  });

  describe('operational errors', () => {
    it('throws for a path that is not a hub path', async () => {
      const error = await captureRejection(check('docs/agents/specs/UPPER.md'));

      expect(error.message).toBe('not a spec hub path: docs/agents/specs/UPPER.md');
    });

    it('throws when the hub is absent on the base ref', async () => {
      const error = await captureRejection(check());

      expect(error.message).toBe(`could not read ${HUB} on main`);
    });

    it('throws when the base ref cannot be read', async () => {
      await addSpec();
      preflight.repoConfig = { getSafeBranch: async () => 'origin/nowhere' };
      const error = await captureRejection(check());

      expect(error.message).toBe(`could not read ${HUB} on origin/nowhere`);
    });

    it('throws when the open issues cannot be listed', async () => {
      await addSpec();
      preflight.issueClient = { listOpenIssues: async () => { throw new Error('Error: could not list open issues in o/r'); } };
      const error = await captureRejection(check());

      expect(error.message).toBe('Error: could not list open issues in o/r');
    });
  });
});
