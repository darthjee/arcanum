import { mkdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import ArcanumSplitIssueCreateSubIssue from '../../../../lib/commands/arcanum-split-issue/ArcanumSplitIssueCreateSubIssue.js';
import ArcanumSplitIssuePushSubIssues from '../../../../lib/commands/arcanum-split-issue/ArcanumSplitIssuePushSubIssues.js';
import ArcanumSplitIssueSpecFlowDraft from '../../../../lib/commands/arcanum-split-issue/ArcanumSplitIssueSpecFlowDraft.js';
import ArcanumSplitIssueSpecFlowLink from '../../../../lib/commands/arcanum-split-issue/ArcanumSplitIssueSpecFlowLink.js';
import SplitManifest from '../../../../lib/commands/arcanum-split-issue/SplitManifest.js';
import SpawnIssue from '../../../../lib/commands/shared/SpawnIssue.js';
import RepoContext from '../../../../lib/context/RepoContext.js';
import GithubIssueService from '../../../../lib/services/GithubIssueService.js';
import DispatchFailure from '../../../../lib/utils/errors/DispatchFailure.js';
import SpecTypeLabelApplier from '../../../../lib/utils/spec-hub/SpecTypeLabelApplier.js';
import SpecTypeLabels from '../../../../lib/utils/spec-hub/SpecTypeLabels.js';
import { createFakeGithubWorld } from '../../../support/factories/fakeGithubWorld.js';
import { splitIssueCommandFixture } from '../../../support/factories/splitIssueCommandFixture.js';

const ISSUE_ID = '999';
const HUB = 'docs/agents/specs/my-topic/specs.md';
const POINTER = `**Spec hub:** [${HUB}](${HUB})`;
const FLOW_A_TYPES = ['generation', 'enhancement', 'enhancement', 'implementation_split', 'fold'];
const FLOW_B_TYPES = ['generation', 'enhancement', 'enhancement', 'implementation', 'implementation', 'fold'];

describe('ArcanumSplitIssueSpecFlowLink', () => {
  const fixture = splitIssueCommandFixture();
  let world;
  let context;
  let stderr;

  /**
   * Builds the world and the commands around it.
   * @param {object} [worldOptions] - options for `createFakeGithubWorld`.
   * @returns {void}
   */
  function buildWorld(worldOptions) {
    world = createFakeGithubWorld(worldOptions);

    const origin = {
      resolve: async () => ({ domain: 'github.com', repo: 'darthjee/arcanum' }),
      resolveWithRef: async () => ({ domain: 'github.com', repo: 'darthjee/arcanum', repoRef: 'darthjee/arcanum' })
    };
    const githubToken = { get: async () => 'fake-token' };

    context = new RepoContext({
      repoPath: fixture.repoPath,
      origin,
      githubToken,
      configChain: { read: async () => undefined },
      repoPathValidator: { validate: async () => {} },
      githubIssueService: new GithubIssueService({ origin, githubToken, fetchFn: world.fetchFn })
    });
  }

  beforeEach(() => {
    stderr = jasmine.createSpyObj('stderr', ['write']);
    buildWorld();
  });

  /**
   * Runs a command, normalizing a `DispatchFailure` into a result.
   * @param {() => Promise<string>} action - runs the command.
   * @returns {Promise<{stdout: string, code: number}>} the result.
   */
  async function result(action) {
    try {
      return { stdout: await action(), code: 0 };
    } catch (error) {
      if (error instanceof DispatchFailure) {
        return { stdout: error.stdout, code: error.exitCode };
      }

      throw error;
    }
  }

  /**
   * @param {...string} args - the draft subcommand and its arguments.
   * @returns {Promise<{stdout: string, code: number}>} the result.
   */
  function draft(...args) {
    return result(() => new ArcanumSplitIssueSpecFlowDraft(context, { stderr }).run(ISSUE_ID, ...args));
  }

  /**
   * @param {...string} pairs - the `<draft_file>:<id>` pairs.
   * @returns {Promise<{stdout: string, code: number}>} the result.
   */
  function link(...pairs) {
    const labelApplier = new SpecTypeLabelApplier({ execFileAsync: world.execFileAsync });

    return result(() => new ArcanumSplitIssueSpecFlowLink(context, {
      githubIssueService: context._githubIssueService,
      labelApplier
    }).run(ISSUE_ID, ...pairs));
  }

  /**
   * Pushes every draft through the real push-sub-issues command.
   * @returns {Promise<string[]>} the `CREATED` pairs.
   */
  async function push() {
    const createSubIssue = new ArcanumSplitIssueCreateSubIssue(context, {
      spawnIssue: new SpawnIssue(context, { execFileAsync: world.execFileAsync, sleepFn: async () => {} })
    });
    const stdout = await new ArcanumSplitIssuePushSubIssues(context, { createSubIssue }).run(ISSUE_ID);

    return stdout.split('\n').find((line) => line.startsWith('CREATED=')).slice('CREATED='.length).split(',');
  }

  /**
   * Writes drafts for the types and records flow, hub and types, as the
   * split does.
   * @param {string} flow - the flow.
   * @param {string[]} types - each draft's type, in count order.
   * @returns {Promise<void>} resolves once the set passes `check`.
   */
  async function prepare(flow, types) {
    const dir = path.join(fixture.repoPath, 'docs/agents/issues');

    await mkdir(dir, { recursive: true });
    await new SplitManifest(fixture.repoPath, ISSUE_ID).setFlow(flow);
    await draft('hub', HUB);

    for (const [index, type] of types.entries()) {
      const name = `${ISSUE_ID}_${String(index + 1).padStart(2, '0')}_${type}.md`;

      await writeFile(path.join(dir, name), `# Title ${index + 1}\n\nBody ${index + 1}.\n`);
      await draft('type', name, type);
    }

    expect(await draft('check')).toEqual({ stdout: 'STATUS=ok\n', code: 0 });
  }

  /**
   * @returns {Promise<(object|null)>} the manifest.
   */
  function manifest() {
    return new SplitManifest(fixture.repoPath, ISSUE_ID).read();
  }

  /**
   * @returns {object[]} the calls made so far, narrowed to what the link made.
   */
  function specLabelAdds() {
    return world.labelAdds
      .map(({ issue, labels }) => ({ issue, labels: labels.filter((label) => SpecTypeLabels.typesOf([label]).length) }))
      .filter(({ labels }) => labels.length > 0);
  }

  describe('Flow A, end to end', () => {
    beforeEach(async () => {
      await prepare('specs-first', FLOW_A_TYPES);
    });

    it('stamps the pointer, labels every issue and creates exactly the Flow A edges', async () => {
      const pairs = await push();

      expect(pairs.length).toEqual(5);
      world.issues.forEach(({ body }) => expect(body.split('\n')[0]).toEqual(POINTER));

      const callsBeforeLink = world.calls.length;
      const outcome = await link(...pairs);

      expect(outcome).toEqual({ stdout: 'FLOW=specs-first\nSTATUS=ok\nLABELED=5\nLINKED=6\n', code: 0 });
      expect(specLabelAdds()).toEqual([
        { issue: 101, labels: ['Spec Generation'] },
        { issue: 102, labels: ['Spec Enhancement'] },
        { issue: 103, labels: ['Spec Enhancement'] },
        { issue: 104, labels: ['Spec Split'] },
        { issue: 105, labels: ['Spec Fold'] }
      ]);
      expect(world.dependencyPosts).toEqual([
        { blocked: 102, blocker: 101 },
        { blocked: 103, blocker: 101 },
        { blocked: 104, blocker: 101 },
        { blocked: 104, blocker: 102 },
        { blocked: 104, blocker: 103 },
        { blocked: 105, blocker: 104 }
      ]);
      expect(world.calls.length).toBeGreaterThan(callsBeforeLink);
      expect(await manifest()).toBeNull();
    });

    it('creates the missing labels once, with the canonical colors', async () => {
      await link(...await push());

      const creates = world.calls.filter((call) => call.kind === 'exec' && call.args[1] === 'create');
      const lists = world.calls.filter((call) => call.kind === 'exec' && call.args[0] === 'label' && call.args[1] === 'list');

      expect(lists.length).toEqual(1);
      expect(creates.map((call) => call.args[2])).toEqual([
        'Spec Generation', 'Spec Enhancement', 'Spec Split', 'Spec Fold'
      ]);
    });

  });

  describe('Flow B, end to end', () => {
    it('creates exactly the Flow B edges', async () => {
      await prepare('specs-inline', FLOW_B_TYPES);

      const pairs = await push();

      world.issues.forEach(({ body }) => expect(body.split('\n')[0]).toEqual(POINTER));

      expect(await link(...pairs)).toEqual({
        stdout: 'FLOW=specs-inline\nSTATUS=ok\nLABELED=6\nLINKED=10\n', code: 0
      });
      expect(specLabelAdds().map(({ labels }) => labels[0])).toEqual([
        'Spec Generation', 'Spec Enhancement', 'Spec Enhancement',
        'Spec Implementation', 'Spec Implementation', 'Spec Fold'
      ]);
      expect(world.dependencyPosts).toEqual([
        { blocked: 102, blocker: 101 },
        { blocked: 103, blocker: 101 },
        { blocked: 104, blocker: 101 },
        { blocked: 104, blocker: 102 },
        { blocked: 104, blocker: 103 },
        { blocked: 105, blocker: 101 },
        { blocked: 105, blocker: 102 },
        { blocked: 105, blocker: 103 },
        { blocked: 106, blocker: 104 },
        { blocked: 106, blocker: 105 }
      ]);
      expect(await manifest()).toBeNull();
    });

    it('has no enhancement edges without enhancements', async () => {
      await prepare('specs-inline', ['generation', 'implementation', 'fold']);

      await link(...await push());

      expect(world.dependencyPosts).toEqual([
        { blocked: 102, blocker: 101 },
        { blocked: 103, blocker: 102 }
      ]);
    });
  });

  describe('idempotence', () => {
    it('succeeds when a label and a dependency already exist, creating only the rest', async () => {
      buildWorld({ labels: ['Spec Generation'], blockers: { 102: [101] } });
      await prepare('specs-first', FLOW_A_TYPES);

      const pairs = await push();
      const outcome = await link(...pairs);

      expect(outcome).toEqual({ stdout: 'FLOW=specs-first\nSTATUS=ok\nLABELED=5\nLINKED=6\n', code: 0 });
      expect(world.dependencyPosts.length).toEqual(5);
      expect(world.dependencyPosts).not.toContain({ blocked: 102, blocker: 101 });
      expect(world.calls.filter((call) => call.kind === 'exec' && call.args[1] === 'create').length).toEqual(3);
    });

    it('a full re-run posts nothing', async () => {
      await prepare('specs-first', FLOW_A_TYPES);

      const pairs = await push();

      await link(...pairs);

      const posts = world.dependencyPosts.length;

      await prepare('specs-first', FLOW_A_TYPES);

      expect((await link(...pairs)).code).toEqual(0);
      expect(world.dependencyPosts.length).toEqual(posts);
    });
  });

  describe('partial failure', () => {
    it('keeps the manifest, then a re-run adds only what is missing', async () => {
      buildWorld({ failDependencyFor: [104] });
      await prepare('specs-first', FLOW_A_TYPES);

      const pairs = await push();
      const failed = await link(...pairs);

      expect(failed.code).toEqual(1);
      expect(failed.stdout).toMatch(/^STATUS=failed\nERROR=could not add blocker #\d+ to issue #104 on darthjee\/arcanum\n$/);
      expect(await manifest()).not.toBeNull();
      expect(world.dependencyPosts).toEqual([
        { blocked: 102, blocker: 101 },
        { blocked: 103, blocker: 101 }
      ]);

      world.failDependencyFor.length = 0;

      expect(await link(...pairs)).toEqual({
        stdout: 'FLOW=specs-first\nSTATUS=ok\nLABELED=5\nLINKED=6\n', code: 0
      });
      expect(world.dependencyPosts).toEqual([
        { blocked: 102, blocker: 101 },
        { blocked: 103, blocker: 101 },
        { blocked: 104, blocker: 101 },
        { blocked: 104, blocker: 102 },
        { blocked: 104, blocker: 103 },
        { blocked: 105, blocker: 104 }
      ]);
      expect(await manifest()).toBeNull();
    });

    it('keeps the manifest when a label cannot be applied', async () => {
      await prepare('specs-first', FLOW_A_TYPES);

      const pairs = await push();
      const execFileAsync = async (file, args) => {
        if (args[0] === 'label' && args[1] === 'create') {
          throw new Error('rate limited');
        }

        return world.execFileAsync(file, args);
      };
      const outcome = await result(() => new ArcanumSplitIssueSpecFlowLink(context, {
        githubIssueService: context._githubIssueService,
        labelApplier: new SpecTypeLabelApplier({ execFileAsync })
      }).run(ISSUE_ID, ...pairs));

      expect(outcome.code).toEqual(1);
      expect(outcome.stdout).toContain('STATUS=failed\nERROR=gh label create failed');
      expect(await manifest()).not.toBeNull();
      expect(world.dependencyPosts).toEqual([]);
    });
  });

  describe('flow none and no manifest', () => {
    it('makes no gh or REST call and deletes the manifest for flow none', async () => {
      await new SplitManifest(fixture.repoPath, ISSUE_ID).setFlow('none');

      expect(await link('docs/agents/issues/999_01_a.md:101')).toEqual({
        stdout: 'FLOW=none\nSTATUS=skipped\n', code: 0
      });
      expect(world.calls).toEqual([]);
      expect(await manifest()).toBeNull();
    });

    it('makes no call when there is no manifest', async () => {
      expect(await link('docs/agents/issues/999_01_a.md:101')).toEqual({
        stdout: 'FLOW=none\nSTATUS=skipped\n', code: 0
      });
      expect(world.calls).toEqual([]);
    });

    it('is skipped even with no pairs', async () => {
      expect((await link()).stdout).toEqual('FLOW=none\nSTATUS=skipped\n');
    });
  });

  describe('errors, with nothing applied and the manifest kept', () => {
    beforeEach(async () => {
      await prepare('specs-first', ['generation', 'implementation_split', 'fold']);
    });

    it('fails on a pair whose draft has no recorded type', async () => {
      const outcome = await link(`docs/agents/issues/${ISSUE_ID}_09_unknown.md:101`);

      expect(outcome).toEqual({
        stdout: `STATUS=failed\nERROR=draft ${ISSUE_ID}_09_unknown.md has no type recorded\n`, code: 1
      });
      expect(world.calls).toEqual([]);
      expect(await manifest()).not.toBeNull();
    });

    it('fails when a typed draft has no created issue', async () => {
      const outcome = await link(`${ISSUE_ID}_01_generation.md:101`, `${ISSUE_ID}_02_implementation_split.md:102`);

      expect(outcome.code).toEqual(1);
      expect(outcome.stdout).toContain(`typed draft ${ISSUE_ID}_03_fold.md has no created issue id`);
      expect(world.calls).toEqual([]);
    });

    it('fails on a draft listed twice', async () => {
      const outcome = await link(`${ISSUE_ID}_01_generation.md:101`, `${ISSUE_ID}_01_generation.md:102`);

      expect(outcome.stdout).toContain('appears more than once');
    });

    ['no-colon', 'a.md:', ':101', 'a.md:abc', 'a.md:1:2x'].forEach((pair) => {
      it(`fails on the malformed pair '${pair}'`, async () => {
        const outcome = await link(pair);

        expect(outcome.code).toEqual(1);
        expect(outcome.stdout).toMatch(/^STATUS=failed\nERROR=invalid pair/);
        expect(world.calls).toEqual([]);
      });
    });

    it('fails on a non-numeric issue id', async () => {
      const outcome = await result(() => new ArcanumSplitIssueSpecFlowLink(context).run('abc'));

      expect(outcome.code).toEqual(1);
      expect(outcome.stdout).toContain('STATUS=failed\nERROR=Usage: spec_flow_link.sh');
    });

    it('fails on a malformed manifest', async () => {
      await writeFile(new SplitManifest(fixture.repoPath, ISSUE_ID).file, '{ nope');

      const outcome = await link(`${ISSUE_ID}_01_generation.md:101`);

      expect(outcome.code).toEqual(1);
      expect(outcome.stdout).toContain('malformed split manifest');
      expect(await readFile(new SplitManifest(fixture.repoPath, ISSUE_ID).file, 'utf8')).toEqual('{ nope');
    });

    it('fails when the blockers cannot be read', async () => {
      const failing = async (url, options) => (url.includes('/dependencies/')
        ? { ok: false, status: 500 }
        : world.fetchFn(url, options));
      const origin = {
        resolve: async () => ({ domain: 'github.com', repo: 'darthjee/arcanum' }),
        resolveWithRef: async () => ({ domain: 'github.com', repo: 'darthjee/arcanum', repoRef: 'darthjee/arcanum' })
      };
      const githubIssueService = new GithubIssueService({
        origin, githubToken: { get: async () => 'fake-token' }, fetchFn: failing
      });
      const outcome = await result(() => new ArcanumSplitIssueSpecFlowLink(context, {
        githubIssueService,
        labelApplier: new SpecTypeLabelApplier({ execFileAsync: world.execFileAsync })
      }).run(ISSUE_ID, ...[
        'generation', 'implementation_split', 'fold'
      ].map((type, index) => `${ISSUE_ID}_0${index + 1}_${type}.md:${101 + index}`)));

      expect(outcome.stdout).toContain('STATUS=failed\nERROR=Error: could not fetch blockers of #102');
      expect(await manifest()).not.toBeNull();
    });
  });

  it('never prints the token', async () => {
    await prepare('specs-first', FLOW_A_TYPES);

    const pairs = await push();
    const outcome = await link(...pairs);

    expect(outcome.stdout).not.toContain('fake-token');
    expect(JSON.stringify(world.calls)).not.toContain('fake-token');
  });
});
