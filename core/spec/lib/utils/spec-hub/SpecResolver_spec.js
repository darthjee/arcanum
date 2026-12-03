import { chmod, mkdir, symlink, writeFile } from 'node:fs/promises';
import path from 'node:path';
import SpecFoldFooter from '../../../../lib/utils/spec-hub/SpecFoldFooter.js';
import SpecResolver from '../../../../lib/utils/spec-hub/SpecResolver.js';
import { captureRejection } from '../../../support/utils/captureRejection.js';
import { createSpecRepo } from '../../../support/utils/specRepo.js';
import { createTempDir, removeTempDir } from '../../../support/utils/tempDir.js';

const TOPIC = 'docs/agents/specs/my-topic';
const HUB = `${TOPIC}/specs.md`;
const FLAT_HUB = 'docs/agents/specs/flat.md';

/**
 * Build a pointer line whose link text and target are both `hub`.
 * @param {string} hub - the hub path.
 * @returns {string} the pointer line.
 */
const pointer = (hub) => `**Spec hub:** [${hub}](${hub})`;

/**
 * Build a hub document listing the given link targets under `## Parts`.
 * @param {...string} targets - the part link targets.
 * @returns {string} the hub content.
 */
const hubWith = (...targets) => [
  '# Spec', '', 'See [outside](../elsewhere.md).', '', '## Parts', '',
  ...targets.map((target) => `- [part](${target})`),
  '', '## Fold map', '', '[also outside](../../x.md)', ''
].join('\n');

describe('SpecResolver', () => {
  let repoPath;
  let resolver;

  /**
   * Write a file under the temp repo.
   * @param {string} file - the repo-relative path.
   * @param {string} [content] - the content.
   */
  const write = async (file, content = '# doc\n') => {
    await mkdir(path.dirname(path.join(repoPath, file)), { recursive: true });
    await writeFile(path.join(repoPath, file), content);
  };

  /**
   * Symlink `link` to `target`, both relative to the temp repo.
   * @param {string} target - the existing path.
   * @param {string} link - the link to create.
   */
  const link = async (target, link) => {
    await mkdir(path.dirname(path.join(repoPath, link)), { recursive: true });
    await symlink(path.join(repoPath, target), path.join(repoPath, link));
  };

  beforeEach(async () => {
    repoPath = await createTempDir('arcanum-core-spec-resolver-');
    resolver = new SpecResolver({ repoPath });
  });

  afterEach(async () => {
    await removeTempDir(repoPath);
  });

  describe('#resolve', () => {
    describe('with no pointer', () => {
      it('is none, with the empty stable shape', async () => {
        expect(await resolver.resolve('## Context\n')).toEqual({
          state: 'none',
          hub: null,
          parts: [],
          missing_parts: [],
          reason: null,
          source_line: null,
          warnings: [],
          evidence: {}
        });
      });

      it('does not touch the file system', async () => {
        const unusable = new SpecResolver({ repoPath: '\u0000' });

        expect((await unusable.resolve('nothing')).state).toEqual('none');
      });

      it('ignores a pointer inside a fenced code block', async () => {
        for (const fence of ['```', '~~~']) {
          const result = await resolver.resolve(`${fence}\n${pointer(HUB)}\n${fence}\n`);

          expect(result.state).toEqual('none');
        }
      });
    });

    describe('with a ready spec', () => {
      beforeEach(async () => {
        await write(HUB, hubWith('b.md', './a.md', 'sub/c.md', 'b.md'));
        await write(`${TOPIC}/a.md`);
        await write(`${TOPIC}/b.md`);
        await write(`${TOPIC}/sub/c.md`);
      });

      it('lists the parts in hub order, deduplicated, ignoring links outside ## Parts', async () => {
        expect(await resolver.resolve(pointer(HUB))).toEqual({
          state: 'ready',
          hub: HUB,
          parts: [`${TOPIC}/b.md`, `${TOPIC}/a.md`, `${TOPIC}/sub/c.md`],
          missing_parts: [],
          reason: null,
          source_line: pointer(HUB),
          warnings: [],
          evidence: {}
        });
      });

      it('warns about a second pointer and honours the first', async () => {
        const result = await resolver.resolve(`${pointer(HUB)}\n\n${pointer(FLAT_HUB)}\n`);

        expect(result.state).toEqual('ready');
        expect(result.hub).toEqual(HUB);
        expect(result.warnings)
          .toEqual([`an extra spec hub pointer on line 3 is ignored: ${pointer(FLAT_HUB)}`]);
      });

      it('warns about a pointer away from the canonical spot', async () => {
        const result = await resolver.resolve(`## Context\r\n\r\n${pointer(HUB)}\r\n`);

        expect(result.state).toEqual('ready');
        expect(result.warnings)
          .toEqual(['the spec hub pointer on line 3 is not at the canonical spot']);
      });
    });

    describe('with a hub without parts', () => {
      it('is ready for a single-file hub', async () => {
        await write(FLAT_HUB, '# Spec\n\n[other](my-topic/specs.md)\n');

        const result = await resolver.resolve(pointer(FLAT_HUB));

        expect(result.state).toEqual('ready');
        expect(result.parts).toEqual([]);
      });

      it('is ready for a directory hub with no ## Parts heading', async () => {
        await write(HUB, '# Spec\n\n```\n## Parts\n- [x](x.md)\n```\n');

        const result = await resolver.resolve(pointer(HUB));

        expect(result.state).toEqual('ready');
        expect(result.parts).toEqual([]);
      });

      it('ignores links in a fenced block under ## Parts', async () => {
        await write(HUB, '## Parts\n\n~~~\n[x](x.md)\n~~~\n');

        expect((await resolver.resolve(pointer(HUB))).state).toEqual('ready');
      });
    });

    describe('with an invalid pointer', () => {
      const cases = {
        'a text/target mismatch': `**Spec hub:** [${HUB}](${FLAT_HUB})`,
        'a non-canonical path': pointer(`./${HUB}`),
        'a non-hub shape': pointer(`${TOPIC}/flows.md`),
        'trailing text': `${pointer(HUB)} and more`
      };

      Object.entries(cases).forEach(([name, line]) => {
        it(`is invalid for ${name}, without reading anything`, async () => {
          const unusable = new SpecResolver({ repoPath: '\u0000' });

          expect(await unusable.resolve(line)).toEqual(jasmine.objectContaining({
            state: 'not_ready', reason: 'invalid', hub: null, source_line: line
          }));
        });
      });
    });

    describe('with a disallowed part link', () => {
      const targets = {
        'a parent segment': '../other/x.md',
        'an absolute target': '/etc/x.md',
        'another topic': 'sub/../../other/x.md',
        'a URL': 'https://example.com/x.md',
        'a fragment': 'a.md#x',
        'a query': 'a.md?x=1',
        'a non-Markdown file': 'a.txt',
        'a trailing slash': 'a.md/',
        'a link title': 'a.md "A"',
        'an angle-bracket target': '<a.md>'
      };

      Object.entries(targets).forEach(([name, target]) => {
        it(`is invalid for ${name}`, async () => {
          await write(HUB, hubWith('a.md', target));
          await write(`${TOPIC}/a.md`);

          expect(await resolver.resolve(pointer(HUB))).toEqual(jasmine.objectContaining({
            state: 'not_ready', reason: 'invalid', hub: HUB, parts: [], missing_parts: []
          }));
        });
      });

      it('is invalid for a single-file hub that lists a part', async () => {
        await write(FLAT_HUB, hubWith('flat.md'));

        expect((await resolver.resolve(pointer(FLAT_HUB))).reason).toEqual('invalid');
      });

      it('is invalid for a part that is a directory', async () => {
        await write(HUB, hubWith('dir.md'));
        await mkdir(path.join(repoPath, TOPIC, 'dir.md'));

        expect((await resolver.resolve(pointer(HUB))).reason).toEqual('invalid');
      });

      it('is invalid, not partial, when another part is also missing', async () => {
        await write(HUB, hubWith('gone.md', 'dir.md'));
        await mkdir(path.join(repoPath, TOPIC, 'dir.md'));

        expect((await resolver.resolve(pointer(HUB))).reason).toEqual('invalid');
      });
    });

    describe('with a hub that is a directory', () => {
      it('is invalid', async () => {
        await mkdir(path.join(repoPath, FLAT_HUB), { recursive: true });

        expect(await resolver.resolve(pointer(FLAT_HUB)))
          .toEqual(jasmine.objectContaining({ state: 'not_ready', reason: 'invalid', hub: FLAT_HUB }));
      });
    });

    describe('with symlinks', () => {
      it('rejects a symlinked hub, even one resolving inside the spec root', async () => {
        await write(`${TOPIC}/real.md`);
        await link(`${TOPIC}/real.md`, HUB);

        expect((await resolver.resolve(pointer(HUB))).reason).toEqual('invalid');
      });

      it('rejects a symlinked part', async () => {
        await write(HUB, hubWith('a.md'));
        await write(`${TOPIC}/real.md`);
        await link(`${TOPIC}/real.md`, `${TOPIC}/a.md`);

        expect((await resolver.resolve(pointer(HUB))).reason).toEqual('invalid');
      });

      it('rejects a symlinked topic directory', async () => {
        await write('elsewhere/specs.md');
        await link('elsewhere', TOPIC);

        expect((await resolver.resolve(pointer(HUB))).reason).toEqual('invalid');
      });

      it('rejects a symlinked folder between the topic directory and a part', async () => {
        await write(HUB, hubWith('sub/a.md'));
        await write('elsewhere/a.md');
        await link('elsewhere', `${TOPIC}/sub`);

        expect((await resolver.resolve(pointer(HUB))).reason).toEqual('invalid');
      });
    });

    describe('with absent files', () => {
      it('is missing when the hub is absent', async () => {
        expect(await resolver.resolve(pointer(HUB))).toEqual(jasmine.objectContaining({
          state: 'not_ready', reason: 'missing', hub: HUB, parts: [], missing_parts: [HUB]
        }));
      });

      it('is partial with every absent part', async () => {
        await write(HUB, hubWith('a.md', 'b.md', 'c.md'));
        await write(`${TOPIC}/b.md`);

        expect(await resolver.resolve(pointer(HUB))).toEqual(jasmine.objectContaining({
          state: 'not_ready', reason: 'partial', hub: HUB, parts: [],
          missing_parts: [`${TOPIC}/a.md`, `${TOPIC}/c.md`]
        }));
      });
    });

    describe('with an unreadable file', () => {
      beforeEach(() => {
        if (process.getuid?.() === 0) {
          pending('root can read any file');
        }
      });

      [HUB, `${TOPIC}/a.md`].forEach((file) => {
        it(`throws for ${path.basename(file)}`, async () => {
          await write(HUB, hubWith('a.md'));
          await write(`${TOPIC}/a.md`);
          await chmod(path.join(repoPath, file), 0o000);

          const error = await captureRejection(resolver.resolve(pointer(HUB)));

          expect(error.code).toEqual('EACCES');
        });
      });
    });
  });

  describe('#resolve with git history', () => {
    let repo;

    beforeEach(async () => {
      repo = await createSpecRepo();
    });

    afterEach(async () => {
      await repo.cleanup();
    });

    const resolve = (line) => new SpecResolver({ repoPath: repo.repoPath }).resolve(line);

    it('is ready for a spec that exists only in the working tree', async () => {
      await repo.write(HUB, hubWith('a.md'));
      await repo.write(`${TOPIC}/a.md`);

      expect((await resolve(pointer(HUB))).state).toEqual('ready');
    });

    it('reports history none for a spec that never existed', async () => {
      expect((await resolve(pointer(HUB))).evidence).toEqual({
        [HUB]: { history: 'none', commit: null, renamed_to: null, folded_into: [] }
      });
    });

    it('reports the deletion commit and the fold destination of a folded spec', async () => {
      await repo.write(HUB, hubWith());
      await repo.commit('add');
      await repo.git('rm', '--quiet', HUB);
      await repo.write('docs/agents/architecture/x.md', `# X\n\n${SpecFoldFooter.line(HUB, 946)}\n`);
      const sha = await repo.commit('fold');

      expect(await resolve(pointer(HUB))).toEqual(jasmine.objectContaining({
        state: 'not_ready',
        reason: 'missing',
        missing_parts: [HUB],
        evidence: {
          [HUB]: {
            history: 'deleted',
            commit: sha,
            renamed_to: null,
            folded_into: [{ file: 'docs/agents/architecture/x.md', issue: 946 }]
          }
        }
      }));
    });

    it('reports evidence for each missing part', async () => {
      await repo.write(HUB, hubWith('a.md', 'b.md'));
      await repo.write(`${TOPIC}/a.md`);
      await repo.commit('add');
      await repo.git('rm', '--quiet', `${TOPIC}/a.md`);
      const sha = await repo.commit('remove a');

      const result = await resolve(pointer(HUB));

      expect(result.reason).toEqual('partial');
      expect(result.evidence).toEqual({
        [`${TOPIC}/a.md`]: { history: 'deleted', commit: sha, renamed_to: null, folded_into: [] },
        [`${TOPIC}/b.md`]: { history: 'none', commit: null, renamed_to: null, folded_into: [] }
      });
    });

    it('does not search fold footers for missing parts of an existing hub', async () => {
      await repo.write(HUB, hubWith('a.md'));
      await repo.write('docs/agents/architecture/x.md', `# X\n\n${SpecFoldFooter.line(HUB, 946)}\n`);
      await repo.commit('reuse a folded topic path');
      const find = spyOn(SpecFoldFooter, 'find').and.callThrough();

      const result = await resolve(pointer(HUB));

      expect(result.reason).toEqual('partial');
      expect(result.evidence).toEqual({
        [`${TOPIC}/a.md`]: { history: 'none', commit: null, renamed_to: null, folded_into: [] }
      });
      expect(find).not.toHaveBeenCalled();
    });
  });
});
