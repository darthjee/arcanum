import { mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import path from 'node:path';
import ArcanumSplitIssueSpecFlowDraft from '../../../../lib/commands/arcanum-split-issue/ArcanumSplitIssueSpecFlowDraft.js';
import SplitManifest from '../../../../lib/commands/arcanum-split-issue/SplitManifest.js';
import DispatchFailure from '../../../../lib/utils/errors/DispatchFailure.js';
import { SPEC_DRIVEN_HUB, SPEC_DRIVEN_UNITS, installSpecDrivenHub } from '../../../support/factories/specDrivenHub.js';
import { splitIssueCommandFixture } from '../../../support/factories/splitIssueCommandFixture.js';

const ISSUE_ID = '999';
const HUB = 'docs/agents/specs/my-topic/specs.md';
const POINTER = `**Spec hub:** [${HUB}](${HUB})`;
const OTHER_HUB = 'docs/agents/specs/other.md';

describe('ArcanumSplitIssueSpecFlowDraft', () => {
  const fixture = splitIssueCommandFixture();
  let stderr;
  let manifest;

  beforeEach(() => {
    stderr = jasmine.createSpyObj('stderr', ['write']);
    manifest = new SplitManifest(fixture.repoPath, ISSUE_ID);
  });

  /**
   * Runs the command.
   * @param {...string} args - the subcommand and its arguments.
   * @returns {Promise<{stdout: string, code: number}>} the result.
   */
  async function call(...args) {
    const command = new ArcanumSplitIssueSpecFlowDraft({ repoPath: fixture.repoPath }, { stderr });

    try {
      return { stdout: await command.run(ISSUE_ID, ...args), code: 0 };
    } catch (error) {
      if (error instanceof DispatchFailure) {
        return { stdout: error.stdout, code: error.exitCode };
      }

      throw error;
    }
  }

  /**
   * Writes a draft the way `create_sub_issue_file` does.
   * @param {string} name - the draft's file name.
   * @param {string} [body] - the text after the H1.
   * @returns {Promise<string>} the draft's absolute path.
   */
  async function writeDraft(name, body = 'Do the thing.\n') {
    const file = path.join(fixture.repoPath, 'docs/agents/issues', name);

    await mkdir(path.dirname(file), { recursive: true });
    await writeFile(file, `# Title of ${name}\n\n${body}`);

    return file;
  }

  /**
   * Records flow and hub.
   * @param {string} flow - the flow.
   * @returns {Promise<void>} resolves once recorded.
   */
  async function record(flow) {
    await manifest.setFlow(flow);
    await manifest.setHub(HUB);
  }

  /**
   * @returns {string} everything written to stderr.
   */
  function stderrText() {
    return stderr.write.calls.allArgs().map(([text]) => text).join('');
  }

  describe('suggest-hub', () => {
    [
      ['Spec-first split flow', 'docs/agents/specs/spec-first-split-flow/specs.md'],
      ['  Hello,   World!!  ', 'docs/agents/specs/hello-world/specs.md'],
      ['Fix #123: the (bug)', 'docs/agents/specs/fix-123-the-bug/specs.md'],
      ['ÅÄÖ Über 2', 'docs/agents/specs/ber-2/specs.md'],
      ['a', 'docs/agents/specs/a/specs.md']
    ].forEach(([title, hub]) => {
      it(`turns '${title}' into ${hub}`, async () => {
        expect(await call('suggest-hub', title)).toEqual({ stdout: `HUB=${hub}\n`, code: 0 });
      });
    });

    it('produces a path SpecHubPointer accepts', async () => {
      await manifest.setFlow('specs-first');

      const { stdout } = await call('suggest-hub', 'Some Parent: Title');

      expect((await call('hub', stdout.slice('HUB='.length).trim())).code).toEqual(0);
    });

    it('exits 2 when the title has nothing to build a topic from', async () => {
      const { stdout, code } = await call('suggest-hub', '!!! ---');

      expect(code).toEqual(2);
      expect(stdout).toMatch(/^ERROR=/);
    });

    it('writes nothing, not even without a manifest', async () => {
      await call('suggest-hub', 'Some title');

      expect(await manifest.read()).toBeNull();
    });

    it('exits 1 without a title', async () => {
      expect((await call('suggest-hub')).code).toEqual(1);
    });
  });

  describe('hub', () => {
    ['docs/agents/specs/topic.md', 'docs/agents/specs/my-topic/specs.md'].forEach((hub) => {
      it(`accepts and records ${hub}`, async () => {
        await manifest.setFlow('specs-first');

        expect(await call('hub', hub)).toEqual({ stdout: `HUB=${hub}\n`, code: 0 });
        expect((await manifest.read()).hub).toEqual(hub);
      });
    });

    [
      ['a parent-directory escape', 'docs/agents/specs/../plans/x.md'],
      ['an absolute path', '/etc/passwd'],
      ['an absolute path under specs', '/repo/docs/agents/specs/topic.md'],
      ['a non-hub part', 'docs/agents/specs/my-topic/part-a.md'],
      ['a non-canonical path', 'docs/agents/specs//topic.md'],
      ['a dot segment', 'docs/agents/specs/./topic.md'],
      ['a path outside the specs root', 'docs/agents/plans/topic.md'],
      ['an upper-case topic', 'docs/agents/specs/Topic.md'],
      ['an empty path', '']
    ].forEach(([name, hub]) => {
      it(`rejects ${name}, writing nothing`, async () => {
        await manifest.setFlow('specs-first');

        const { stdout, code } = await call('hub', hub);

        expect(code).toEqual(2);
        expect(stdout).toMatch(/^ERROR=Invalid spec hub path/);
        expect((await manifest.read()).hub).toBeNull();
      });
    });

    it('strips control characters from the echoed path', async () => {
      await manifest.setFlow('specs-first');

      const { stdout } = await call('hub', 'docs/agents/specs/x\u001b[31m\nmore.md');

      expect(stdout).not.toContain('\u001b');
      expect(stdout.trim().split('\n').length).toEqual(1);
    });

    it('exits 1 when no flow is recorded', async () => {
      expect((await call('hub', HUB)).code).toEqual(1);
      expect(stderrText()).toContain('no spec flow recorded');
    });

    it('exits 1 for flow none', async () => {
      await manifest.setFlow('none');

      expect((await call('hub', HUB)).code).toEqual(1);
      expect((await manifest.read()).hub).toBeNull();
    });

    it('exits 1 without exactly one argument', async () => {
      await manifest.setFlow('specs-first');

      expect((await call('hub')).code).toEqual(1);
      expect((await call('hub', HUB, 'extra')).code).toEqual(1);
    });
  });

  describe('type', () => {
    it('records the type and stamps the pointer after the H1', async () => {
      await record('specs-first');

      const file = await writeDraft('999_01_gen.md');

      expect(await call('type', file, 'generation')).toEqual({ stdout: 'TYPE=generation\n', code: 0 });
      expect(await readFile(file, 'utf8')).toEqual(`# Title of 999_01_gen.md\n\n${POINTER}\n\nDo the thing.\n`);
      expect((await manifest.read()).types).toEqual({ '999_01_gen.md': 'generation' });
    });

    it('leaves the pointer on line 1 of the body the push sends', async () => {
      await record('specs-inline');

      const file = await writeDraft('999_01_gen.md');

      await call('type', file, 'generation');

      const [, ...afterH1] = (await readFile(file, 'utf8')).split('\n');
      const body = afterH1.slice(afterH1.indexOf('') + 1).join('\n');

      expect(body.split('\n')[0]).toEqual(POINTER);
    });

    it('accepts a bare name and a docs/agents/issues path', async () => {
      await record('specs-first');
      await writeDraft('999_01_gen.md');
      await writeDraft('999_02_enh.md');

      expect((await call('type', '999_01_gen.md', 'generation')).code).toEqual(0);
      expect((await call('type', 'docs/agents/issues/999_02_enh.md', 'enhancement')).code).toEqual(0);
      expect((await manifest.read()).types).toEqual({
        '999_01_gen.md': 'generation', '999_02_enh.md': 'enhancement'
      });
    });

    it('is idempotent: a second run leaves the draft as it was', async () => {
      await record('specs-first');

      const file = await writeDraft('999_01_gen.md');

      await call('type', file, 'generation');

      const stamped = await readFile(file, 'utf8');

      expect(await call('type', file, 'generation')).toEqual({ stdout: 'TYPE=generation\n', code: 0 });
      expect(await readFile(file, 'utf8')).toEqual(stamped);
    });

    it('can change the recorded type of a draft', async () => {
      await record('specs-first');

      const file = await writeDraft('999_01_gen.md');

      await call('type', file, 'enhancement');
      await call('type', file, 'generation');

      expect((await manifest.read()).types).toEqual({ '999_01_gen.md': 'generation' });
    });

    it('exits 2 on a different pointer, changing nothing', async () => {
      await record('specs-first');

      const file = await writeDraft('999_01_gen.md', `**Spec hub:** [${OTHER_HUB}](${OTHER_HUB})\n\nBody.\n`);
      const before = await readFile(file, 'utf8');
      const { stdout, code } = await call('type', file, 'generation');

      expect(code).toEqual(2);
      expect(stdout).toContain('ERROR=the draft already has a different spec hub pointer');
      expect(await readFile(file, 'utf8')).toEqual(before);
      expect((await manifest.read()).types).toEqual({});
    });

    it('exits 2 on a malformed pointer already in the draft', async () => {
      await record('specs-first');

      const file = await writeDraft('999_01_gen.md', '**Spec hub:** nothing\n\nBody.\n');

      expect((await call('type', file, 'generation')).code).toEqual(2);
    });

    it('ignores a pointer inside a code fence', async () => {
      await record('specs-first');

      const file = await writeDraft('999_01_gen.md', `\`\`\`\n${POINTER}\n\`\`\`\n`);

      expect((await call('type', file, 'generation')).code).toEqual(0);
      expect(await readFile(file, 'utf8')).toContain(`${POINTER}\n\n\`\`\``);
    });

    it('stamps a draft that is only an H1', async () => {
      await record('specs-first');

      const file = path.join(fixture.repoPath, 'docs/agents/issues/999_01_gen.md');

      await mkdir(path.dirname(file), { recursive: true });
      await writeFile(file, '# Only a title\n');

      expect((await call('type', file, 'generation')).code).toEqual(0);
      expect(await readFile(file, 'utf8')).toContain(POINTER);
    });

    it('rejects an unknown type, changing nothing', async () => {
      await record('specs-first');

      const file = await writeDraft('999_01_gen.md');
      const before = await readFile(file, 'utf8');
      const { stdout, code } = await call('type', file, 'bogus');

      expect(code).toEqual(2);
      expect(stdout).toContain('ERROR=invalid type');
      expect(await readFile(file, 'utf8')).toEqual(before);
    });

    it('rejects implementation in Flow A and implementation_split in Flow B', async () => {
      await record('specs-first');

      const file = await writeDraft('999_01_gen.md');
      const before = await readFile(file, 'utf8');

      expect((await call('type', file, 'implementation')).code).toEqual(2);
      expect((await call('type', file, 'implementation_split')).code).toEqual(0);

      await record('specs-inline');

      expect((await call('type', file, 'implementation_split')).code).toEqual(2);
      expect((await call('type', file, 'implementation')).code).toEqual(0);
      expect(await readFile(file, 'utf8')).not.toEqual(before);
    });

    [
      ['a path that escapes the issues folder', '../../../etc/passwd'],
      ['an absolute path outside the repo', '/etc/passwd'],
      ['a nested path', 'docs/agents/issues/sub/999_01_x.md'],
      ['another issue\'s draft', '1000_01_x.md'],
      ['a file that is not a numbered draft', 'notes.md'],
      ['the manifest itself', '999.split.json']
    ].forEach(([name, draft]) => {
      it(`rejects ${name}`, async () => {
        await record('specs-first');

        const { stdout, code } = await call('type', draft, 'generation');

        expect(code).toEqual(2);
        expect(stdout).toMatch(/^ERROR=/);
        expect((await manifest.read()).types).toEqual({});
      });
    });

    it('exits 1 when the draft does not exist', async () => {
      await record('specs-first');

      expect((await call('type', '999_01_missing.md', 'generation')).code).toEqual(1);
      expect(stderrText()).toContain('draft not found');
    });

    it('exits 1 without a recorded flow', async () => {
      const file = await writeDraft('999_01_gen.md');

      expect((await call('type', file, 'generation')).code).toEqual(1);
    });

    it('exits 1 for flow none', async () => {
      await manifest.setFlow('none');

      const file = await writeDraft('999_01_gen.md');

      expect((await call('type', file, 'generation')).code).toEqual(1);
    });

    it('exits 1 without a recorded hub', async () => {
      await manifest.setFlow('specs-first');

      const file = await writeDraft('999_01_gen.md');

      expect((await call('type', file, 'generation')).code).toEqual(1);
      expect(stderrText()).toContain('no spec hub recorded');
    });

    it('exits 1 without exactly two arguments', async () => {
      await record('specs-first');

      expect((await call('type', '999_01_gen.md')).code).toEqual(1);
    });
  });

  describe('check', () => {
    /**
     * Writes drafts and records their types.
     * @param {string} flow - the flow.
     * @param {string[]} types - each draft's type, in count order.
     * @returns {Promise<void>} resolves once recorded.
     */
    async function setUp(flow, types) {
      await record(flow);

      for (const [index, type] of types.entries()) {
        const name = `${ISSUE_ID}_${String(index + 1).padStart(2, '0')}_${type}.md`;
        const file = await writeDraft(name);

        await call('type', file, type);
      }
    }

    it('passes a Flow A set, with and without enhancements', async () => {
      await setUp('specs-first', ['generation', 'enhancement', 'enhancement', 'implementation_split', 'fold']);

      expect(await call('check')).toEqual({ stdout: 'STATUS=ok\n', code: 0 });
    });

    it('passes a minimal Flow A set', async () => {
      await setUp('specs-first', ['generation', 'implementation_split', 'fold']);

      expect((await call('check')).code).toEqual(0);
    });

    it('passes a Flow B set with several implementations', async () => {
      await setUp('specs-inline', ['generation', 'enhancement', 'implementation', 'implementation', 'fold']);

      expect(await call('check')).toEqual({ stdout: 'STATUS=ok\n', code: 0 });
    });

    it('fails on an untyped draft', async () => {
      await setUp('specs-first', ['generation', 'implementation_split']);
      await writeDraft('999_03_fold.md');

      expect(await call('check')).toEqual({
        stdout: 'STATUS=invalid\nREASON=draft 999_03_fold.md has no type recorded\n',
        code: 2
      });
    });

    it('fails on a type recorded for a missing draft', async () => {
      await setUp('specs-first', ['generation', 'implementation_split', 'fold']);
      await manifest.setType('999_09_ghost.md', 'enhancement');

      expect(await call('check')).toEqual({
        stdout: 'STATUS=invalid\nREASON=type recorded for 999_09_ghost.md, but no such draft exists\n',
        code: 2
      });
    });

    it('fails on the wrong order', async () => {
      await setUp('specs-first', ['generation', 'implementation_split', 'enhancement', 'fold']);

      const { stdout, code } = await call('check');

      expect(code).toEqual(2);
      expect(stdout).toEqual('STATUS=invalid\nREASON=expected fold at position 3, got enhancement\n');
    });

    it('fails a Flow B set with no implementation, suggesting Flow A', async () => {
      await setUp('specs-inline', ['generation', 'enhancement', 'fold']);

      const { stdout, code } = await call('check');

      expect(code).toEqual(2);
      expect(stdout).toContain('STATUS=invalid\nREASON=');
      expect(stdout).toContain('at least one implementation issue');
      expect(stdout).toContain('Flow A');
    });

    it('fails a Flow A set with two implementation_split issues', async () => {
      await setUp('specs-first', ['generation', 'implementation_split', 'implementation_split', 'fold']);

      const { stdout, code } = await call('check');

      expect(code).toEqual(2);
      expect(stdout).toEqual('STATUS=invalid\nREASON=expected fold at position 3, got implementation_split\n');
    });

    it('fails when there are no drafts at all', async () => {
      await record('specs-first');

      expect((await call('check')).code).toEqual(2);
    });

    it('orders drafts by count, not by recorded order', async () => {
      await record('specs-first');

      for (const [name, type] of [
        ['999_03_c.md', 'fold'], ['999_01_a.md', 'generation'], ['999_02_b.md', 'implementation_split']
      ]) {
        await call('type', await writeDraft(name), type);
      }

      expect((await call('check')).code).toEqual(0);
    });

    it('ignores other issues\' drafts and the manifest file', async () => {
      await setUp('specs-first', ['generation', 'implementation_split', 'fold']);
      await writeDraft('1000_01_other.md');

      expect((await call('check')).code).toEqual(0);
    });

    it('returns ok for flow none', async () => {
      await manifest.setFlow('none');
      await writeDraft('999_01_a.md');

      expect(await call('check')).toEqual({ stdout: 'STATUS=ok\n', code: 0 });
    });

    it('returns ok when there is no manifest', async () => {
      expect(await call('check')).toEqual({ stdout: 'STATUS=ok\n', code: 0 });
    });

    it('exits 1 on a malformed manifest', async () => {
      await mkdir(path.dirname(manifest.file), { recursive: true });
      await writeFile(manifest.file, '{ nope');

      expect((await call('check')).code).toEqual(1);
      expect(stderrText()).toContain('malformed split manifest');
    });

    it('exits 1 on arguments', async () => {
      expect((await call('check', 'extra')).code).toEqual(1);
    });
  });

  describe('stamp', () => {
    it('stamps the pointer in pointer_copy mode, verbatim and idempotently', async () => {
      await manifest.setMode('pointer_copy', HUB);

      const file = await writeDraft('999_01_a.md');
      const first = await call('stamp', file);

      expect(first).toEqual({ stdout: 'STAMPED=docs/agents/issues/999_01_a.md\n', code: 0 });
      expect((await readFile(file, 'utf8')).split('\n')[2]).toEqual(POINTER);

      const before = await readFile(file, 'utf8');

      expect((await call('stamp', file)).code).toEqual(0);
      expect(await readFile(file, 'utf8')).toEqual(before);
      expect((await manifest.read()).types).toEqual({});
    });

    it('stamps in spec_driven mode without recording a type', async () => {
      await manifest.setMode('spec_driven', HUB);

      expect((await call('stamp', '999_01_a.md')).code).toEqual(1);
      await writeDraft('999_01_a.md');

      expect((await call('stamp', '999_01_a.md')).code).toEqual(0);
      expect((await manifest.read()).types).toEqual({});
    });

    it('is refused for flow none without a mode', async () => {
      await manifest.setFlow('none');

      const file = await writeDraft('999_01_a.md');

      expect((await call('stamp', file)).code).toEqual(1);
      expect(stderrText()).toContain('no pointer-copy or spec-driven mode recorded');
      expect(await readFile(file, 'utf8')).not.toContain('Spec hub');
    });

    it('is refused for Flow A, with no manifest, and when the hub is invalid', async () => {
      const file = await writeDraft('999_01_a.md');

      expect((await call('stamp', file)).code).toEqual(1);
      await record('specs-first');
      expect((await call('stamp', file)).code).toEqual(1);
      await manifest.setMode('pointer_copy', null);
      expect((await call('stamp', file)).code).toEqual(1);
      expect(stderrText()).toContain('no spec hub recorded');
    });

    it('refuses a draft with a different pointer', async () => {
      await manifest.setMode('pointer_copy', HUB);

      const file = await writeDraft('999_01_a.md', `**Spec hub:** [${OTHER_HUB}](${OTHER_HUB})\n\nBody\n`);
      const { stdout, code } = await call('stamp', file);

      expect(code).toEqual(2);
      expect(stdout).toContain('ERROR=the draft already has a different spec hub pointer');
    });

    it('takes exactly one argument', async () => {
      await manifest.setMode('pointer_copy', HUB);

      expect((await call('stamp')).code).toEqual(1);
    });
  });

  describe('spec-driven mode', () => {
    beforeEach(async () => {
      await manifest.setMode('spec_driven', SPEC_DRIVEN_HUB);
    });

    it('records the implementation type and stamps the pointer', async () => {
      const file = await writeDraft('999_01_a.md');

      expect(await call('type', file, 'implementation')).toEqual({ stdout: 'TYPE=implementation\n', code: 0 });
      expect((await manifest.read()).types).toEqual({ '999_01_a.md': 'implementation' });
      expect(await readFile(file, 'utf8')).toContain(`**Spec hub:** [${SPEC_DRIVEN_HUB}]`);
    });

    for (const type of ['generation', 'enhancement', 'implementation_split', 'fold']) {
      it(`refuses ${type} with the recursion-guard message`, async () => {
        const file = await writeDraft('999_01_a.md');
        const { stdout, code } = await call('type', file, type);

        expect(code).toEqual(2);
        expect(stdout).toEqual(
          'ERROR=a spec-driven split creates implementation issues only; a new spec cycle needs a new epic\n'
        );
        expect((await manifest.read()).types).toEqual({});
        expect(await readFile(file, 'utf8')).not.toContain('Spec hub');
      });
    }

    it('refuses suggest-hub and hub', async () => {
      expect((await call('suggest-hub', 'Title')).code).toEqual(2);
      expect((await call('hub', OTHER_HUB)).stdout).toContain('ERROR=the hub of a spec-driven split comes from');
      expect((await manifest.read()).hub).toEqual(SPEC_DRIVEN_HUB);
    });

    describe('edge', () => {
      beforeEach(async () => {
        for (const name of ['999_01_a.md', '999_02_b.md', '999_03_c.md']) {
          await call('type', await writeDraft(name), 'implementation');
        }
      });

      it('records a confirmed edge, once', async () => {
        expect(await call('edge', '999_02_b.md', '999_01_a.md')).toEqual({
          stdout: 'EDGE=999_02_b.md:999_01_a.md\n', code: 0
        });
        expect((await call('edge', 'docs/agents/issues/999_02_b.md', '999_01_a.md')).code).toEqual(0);
        expect((await manifest.read()).edges).toEqual([{ blocked: '999_02_b.md', blocker: '999_01_a.md' }]);
      });

      it('rejects a self-edge and a cycle', async () => {
        await call('edge', '999_02_b.md', '999_01_a.md');
        await call('edge', '999_03_c.md', '999_02_b.md');

        expect((await call('edge', '999_01_a.md', '999_01_a.md')).code).toEqual(2);
        expect((await call('edge', '999_01_a.md', '999_03_c.md')).code).toEqual(2);
        expect((await manifest.read()).edges.length).toEqual(2);
      });

      it('rejects a draft with no recorded type and a path outside the issues folder', async () => {
        await writeDraft('999_04_d.md');

        expect((await call('edge', '999_04_d.md', '999_01_a.md')).code).toEqual(2);
        expect((await call('edge', '../x.md', '999_01_a.md')).code).toEqual(2);
      });

      it('needs two arguments and a spec-driven split', async () => {
        expect((await call('edge', '999_02_b.md')).code).toEqual(1);
        await manifest.setMode('pointer_copy', HUB);
        expect((await call('edge', '999_02_b.md', '999_01_a.md')).code).toEqual(1);
      });
    });

    describe('check', () => {
      const [RESOLVER, GUARD, ORDERING] = SPEC_DRIVEN_UNITS;

      /**
       * Types two implementation drafts and covers every unit.
       * @returns {Promise<void>} resolves once recorded.
       */
      async function prepare() {
        await installSpecDrivenHub(fixture.repoPath);
        await manifest.setMode('spec_driven', SPEC_DRIVEN_HUB);

        for (const name of ['999_01_a.md', '999_02_b.md']) {
          await call('type', await writeDraft(name), 'implementation');
        }

        await manifest.setCoverage(RESOLVER, { title: 'Title of 999_01_a.md' });
        await manifest.setCoverage(GUARD, { title: 'Title of 999_02_b.md' });
        await manifest.setCoverage(ORDERING, { waived: 'covered elsewhere' });
      }

      it('passes a complete set', async () => {
        await prepare();
        await call('edge', '999_02_b.md', '999_01_a.md');

        expect(await call('check')).toEqual({ stdout: 'STATUS=ok\n', code: 0 });
      });

      it('fails with no draft', async () => {
        await installSpecDrivenHub(fixture.repoPath);

        expect(await call('check')).toEqual({
          stdout: 'STATUS=invalid\nREASON=a spec-driven split needs at least one implementation draft\n',
          code: 2
        });
      });

      it('fails on a non-implementation type recorded in the manifest', async () => {
        await prepare();
        await writeDraft('999_03_c.md');
        await writeFile(manifest.file, JSON.stringify({
          ...(await manifest.read()),
          types: { '999_01_a.md': 'implementation', '999_02_b.md': 'implementation', '999_03_c.md': 'fold' }
        }));

        const { stdout, code } = await call('check');

        expect(code).toEqual(2);
        expect(stdout).toEqual('STATUS=invalid\nREASON=expected implementation at position 3, got fold\n');
      });

      it('fails on a coverage title that matches no draft', async () => {
        await prepare();
        await manifest.setCoverage(RESOLVER, { title: 'Shared resolver' });

        const { stdout, code } = await call('check');

        expect(code).toEqual(2);
        expect(stdout).toContain('STATUS=invalid\nREASON=');
        expect(stdout).toContain('\'Shared resolver\', which is no draft\'s title');
      });

      it('fails on a gap', async () => {
        await prepare();
        await manifest.clearCoverage(ORDERING);

        const { stdout, code } = await call('check');

        expect(code).toEqual(2);
        expect(stdout).toContain(`neither covered nor waived: ${ORDERING}`);
      });

      it('fails on an edge naming a missing draft', async () => {
        await prepare();
        await writeFile(manifest.file, JSON.stringify({
          ...(await manifest.read()),
          edges: [{ blocked: '999_09_ghost.md', blocker: '999_01_a.md' }]
        }));

        expect((await call('check')).stdout).toEqual(
          'STATUS=invalid\nREASON=an edge names 999_09_ghost.md, but no such draft exists\n'
        );
      });

      it('fails when the hub cannot be read', async () => {
        await prepare();
        await rm(path.join(fixture.repoPath, SPEC_DRIVEN_HUB));

        expect((await call('check')).stdout).toContain('cannot be read');
      });

      it('is ok for a pointer_copy manifest', async () => {
        await manifest.setMode('pointer_copy', SPEC_DRIVEN_HUB);
        await writeDraft('999_01_a.md');

        expect(await call('check')).toEqual({ stdout: 'STATUS=ok\n', code: 0 });
      });
    });
  });

  describe('usage', () => {
    it('exits 1 on an unknown subcommand', async () => {
      const { stdout, code } = await call('bogus');

      expect(stdout).toEqual('');
      expect(code).toEqual(1);
      expect(stderrText()).toContain('unknown subcommand');
      expect(stderrText()).toContain('Usage: spec_flow_draft.sh');
    });

    it('exits 1 on a missing subcommand', async () => {
      expect((await call()).code).toEqual(1);
    });

    it('exits 1 on a non-numeric id', async () => {
      const command = new ArcanumSplitIssueSpecFlowDraft({ repoPath: fixture.repoPath }, { stderr });
      const error = await command.run('abc', 'check').catch((thrown) => thrown);

      expect(error.exitCode).toEqual(1);
    });
  });
});
