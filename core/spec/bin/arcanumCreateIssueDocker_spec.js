import { readFile } from 'node:fs/promises';
import path from 'node:path';
import {
  DRAFTS_DIR, PUBLISH_SCRIPT, START_SCRIPT, arcanumCreateIssueRoutingFixture
} from '../support/factories/arcanumCreateIssueRoutingFixture.js';
import {
  createGhNeedsWorld, dockerUnavailableWarning, expectGhNeedsRun, runCalls, splitRunArgv
} from '../support/factories/engineDispatchDockerSetup.js';
import { seedEngineMode } from '../support/utils/engineMode.js';
import { DOCKER_PRESETS, createFakeDockerBin } from '../support/utils/fakeDockerBin.js';

// engine.mode=docker half of the arcanum-create-issue routing spec (see
// arcanumCreateIssue_spec.js). Both shims follow the native-only rule of
// docs/agents/architecture/docker-engine.md#native-only-commands: with their
// real migration-status.json status (`docker`, issue #749) they reach
// `docker run` (a passthrough fake `docker`) through their
// `--needs=global-config,gitconfig,gh`: the global config and global
// gitconfig mounted read-only, `GH_TOKEN` forwarded by name only, the
// repo mounted at its own path (so absolute draft paths mean the same
// thing on both sides) and no TTY flag; with Docker unavailable they fall
// back to native on the host with the "Docker is unavailable" warning.
// The real container is compared with native in core/spec/docker/
// (local only).
//
// GitHub access is stubbed by a fake `gh` on PATH; no case reaches a
// REST call (start's preflight only needs `gh auth token`, and publish's
// cases stop at validation or at a failing token). No case needs a
// confirmation prompt either, so `/dev/tty` is never opened.
describe('arcanum-create-issue native-only routing under docker (via the real start.sh / publish.sh shims)', () => {
  const routing = arcanumCreateIssueRoutingFixture();

  describe('with engine.mode docker', () => {
    let fakeDocker;
    let world;

    /**
     * Seeds `engine.mode=docker`, builds the gh-needs world and a
     * passthrough fake `docker`, and returns the env to run a shim with:
     * the fake `docker` and fake `gh` first on `PATH`, `HOME`, plus the
     * world's `CLAUDE_CONFIG_DIR`, `GIT_CONFIG_GLOBAL` and `GH_TOKEN`.
     * @param {object} [options] - `createFakeDockerBin` options (default
     *   passthrough).
     * @returns {Promise<object>} the env.
     */
    async function buildDockerEnv(options = { mode: 'passthrough' }) {
      await seedEngineMode(routing.repo, 'docker');
      world = await createGhNeedsWorld();
      fakeDocker = await createFakeDockerBin(options);
      const ghEnv = await routing.buildEnv();

      return { ...ghEnv, ...world.env, PATH: `${fakeDocker.binDir}${path.delimiter}${ghEnv.PATH}` };
    }

    /**
     * Asserts the single `docker run` carries the gh-needs mounts and
     * env (`GH_TOKEN` by name only), the repo mounted at its own path,
     * no TTY flag, and `after` following the image.
     * @param {object[]} calls - the fake docker's logged calls.
     * @param {string[]} after - the expected argv after the image.
     * @returns {void}
     */
    function expectCreateIssueRun(calls, after) {
      expectGhNeedsRun(calls, routing.repo.repoPath, after, world);

      runCalls(calls).forEach(({ argv }) => {
        const { flags } = splitRunArgv(argv);

        expect(flags).not.toContain('-t');
        expect(flags).not.toContain('-it');
        expect(flags).not.toContain('--tty');
      });
    }

    afterEach(async () => {
      await fakeDocker.cleanup();
      await world.cleanup();
    });

    it('start.sh --new runs in docker and creates a draft under the repo mount', async () => {
      const result = await routing.runShim(START_SCRIPT, await buildDockerEnv(), routing.repo.repoPath, '--new');
      const match = result.stdout.match(/^STATUS=new\nFILE=(.+\/\.claude\/state\/create-issue\/\d{8}-\d{6}\.md)\n$/);

      expect(result.code).toEqual(0);
      expect(result.stderr).toEqual('');
      expect(match).not.toBeNull();
      expect(match[1].startsWith(path.join(routing.repo.repoPath, DRAFTS_DIR))).toBeTrue();
      expect(await readFile(match[1], 'utf8')).toEqual('');
      expectCreateIssueRun(await fakeDocker.readCalls(), ['arcanum-create-issue-start', routing.repo.repoPath, '--new']);
    });

    it('start.sh --resume runs in docker with the absolute draft path forwarded as-is', async () => {
      const draft = await routing.seedDraft('# A title\n');
      const result = await routing.runShim(START_SCRIPT, await buildDockerEnv(), routing.repo.repoPath, '--resume', draft);

      expect(result).toEqual({ stdout: `STATUS=resumed\nFILE=${draft}\n`, stderr: '', code: 0 });
      expectCreateIssueRun(
        await fakeDocker.readCalls(), ['arcanum-create-issue-start', routing.repo.repoPath, '--resume', draft]
      );
    });

    it('start.sh exits 2 in docker on an unknown --resume draft', async () => {
      const result = await routing.runShim(START_SCRIPT, await buildDockerEnv(), routing.repo.repoPath, '--resume', 'nope.md');

      expect(result).toEqual({ stdout: 'ERROR=unknown draft: nope.md\n', stderr: '', code: 2 });
      expectCreateIssueRun(
        await fakeDocker.readCalls(), ['arcanum-create-issue-start', routing.repo.repoPath, '--resume', 'nope.md']
      );
    });

    it('publish.sh runs in docker and exits 2 on an empty draft body, creating nothing', async () => {
      const draft = await routing.seedDraft('# Only a title\n');
      const result = await routing.runShim(
        PUBLISH_SCRIPT, await buildDockerEnv(), routing.repo.repoPath, draft, 'Title', '--confirmed', 'bug'
      );

      expect(result).toEqual({ stdout: 'ERROR=the draft body is empty\n', stderr: '', code: 2 });
      expectCreateIssueRun(
        await fakeDocker.readCalls(),
        ['arcanum-create-issue-publish', routing.repo.repoPath, draft, 'Title', '--confirmed', 'bug']
      );
    });

    it('publish.sh runs in docker and exits 2 on a malformed label', async () => {
      const draft = await routing.seedDraft('# T\n\nBody.\n');
      const result = await routing.runShim(
        PUBLISH_SCRIPT, await buildDockerEnv(), routing.repo.repoPath, draft, 'Title', '--confirmed', 'a,b'
      );

      expect(result).toEqual({ stdout: 'ERROR=malformed label: "a,b"\n', stderr: '', code: 2 });
      expectCreateIssueRun(
        await fakeDocker.readCalls(),
        ['arcanum-create-issue-publish', routing.repo.repoPath, draft, 'Title', '--confirmed', 'a,b']
      );
    });

    it('falls back to native on the host with the Docker-unavailable warning when the daemon is down', async () => {
      const draft = await routing.seedDraft('# Only a title\n');
      const env = await buildDockerEnv({ inspect: DOCKER_PRESETS.daemonDown });
      const start = await routing.runShim(START_SCRIPT, env, routing.repo.repoPath, '--resume', 'nope.md');
      const publish = await routing.runShim(PUBLISH_SCRIPT, env, routing.repo.repoPath, draft, 'Title', '--confirmed', 'bug');

      expect(start).toEqual({
        stdout: 'ERROR=unknown draft: nope.md\n',
        stderr: dockerUnavailableWarning('daemon not reachable', 'arcanum-create-issue-start'),
        code: 2
      });
      expect(publish).toEqual({
        stdout: 'ERROR=the draft body is empty\n',
        stderr: dockerUnavailableWarning('daemon not reachable', 'arcanum-create-issue-publish'),
        code: 2
      });
      expect(runCalls(await fakeDocker.readCalls())).toEqual([]);
    });
  });
});
