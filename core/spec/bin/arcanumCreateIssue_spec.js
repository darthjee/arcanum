import { readFile } from 'node:fs/promises';
import {
  PUBLISH_SCRIPT, START_SCRIPT, arcanumCreateIssueRoutingFixture
} from '../support/factories/arcanumCreateIssueRoutingFixture.js';
import { seedEngineMode } from '../support/utils/engineMode.js';

// Routing spec for the native-only arcanum-create-issue-start /
// arcanum-create-issue-publish commands (issue #690), run end to end
// through the real arcanum-create-issue/scripts/{start,publish}.sh shims
// and engine_dispatch's --native-only mode. There is no shell twin, so
// there is no parity spec: this spec proves both shims reach
// core/bin/arcanum in every non-docker engine.mode (with only PATH and
// HOME surviving the native path's `env -i`), and that under
// HOME surviving the native path's `env -i`). The engine.mode=docker cases
// are in arcanumCreateIssueDocker_spec.js.
//
// GitHub access is stubbed by a fake `gh` on PATH; no case reaches a
// REST call (start's preflight only needs `gh auth token`, and publish's
// cases stop at validation or at a failing token). No case needs a
// confirmation prompt either, so `/dev/tty` is never opened.
describe('arcanum-create-issue native-only routing (via the real start.sh / publish.sh shims)', () => {
  const routing = arcanumCreateIssueRoutingFixture();

  [undefined, 'shell', 'native'].forEach((mode) => {
    describe(`with engine.mode ${mode === undefined ? 'unset' : mode}`, () => {
      beforeEach(async () => {
        if (mode !== undefined) {
          await seedEngineMode(routing.repo, mode);
        }
      });

      it('start.sh --new creates a draft and prints STATUS=new / FILE=', async () => {
        const result = await routing.runShim(START_SCRIPT, await routing.buildEnv(), routing.repo.repoPath, '--new');
        const match = result.stdout.match(/^STATUS=new\nFILE=(.+\/\.claude\/state\/create-issue\/\d{8}-\d{6}\.md)\n$/);

        expect(result.code).toEqual(0);
        expect(result.stderr).toEqual('');
        expect(match).not.toBeNull();
        expect(await readFile(match[1], 'utf8')).toEqual('');
      });

      it('start.sh --resume resumes an existing draft', async () => {
        const draft = await routing.seedDraft('# A title\n');
        const result = await routing.runShim(START_SCRIPT, await routing.buildEnv(), routing.repo.repoPath, '--resume', draft);

        expect(result.code).toEqual(0);
        expect(result.stdout).toMatch(/^STATUS=resumed\nFILE=.+\/20261001-120000\.md\n$/);
      });

      it('start.sh fails the preflight with STATUS=error when gh is not authenticated', async () => {
        const result = await routing.runShim(START_SCRIPT, await routing.buildEnv({ authTokenAlwaysFails: true }), routing.repo.repoPath, '--new');

        expect(result.code).toEqual(1);
        expect(result.stdout).toMatch(/^STATUS=error\nERROR=.+\n$/);
      });

      it('start.sh exits 2 on an unknown --resume draft', async () => {
        const result = await routing.runShim(START_SCRIPT, await routing.buildEnv(), routing.repo.repoPath, '--resume', 'nope.md');

        expect(result.code).toEqual(2);
        expect(result.stdout).toEqual('ERROR=unknown draft: nope.md\n');
      });

      it('publish.sh exits 2 on an empty draft body, creating nothing', async () => {
        const draft = await routing.seedDraft('# Only a title\n');
        const result = await routing.runShim(PUBLISH_SCRIPT, await routing.buildEnv(), routing.repo.repoPath, draft, 'Title', '--confirmed', 'bug');

        expect(result.code).toEqual(2);
        expect(result.stdout).toEqual('ERROR=the draft body is empty\n');
      });

      it('publish.sh exits 2 on a malformed label', async () => {
        const draft = await routing.seedDraft('# T\n\nBody.\n');
        const result = await routing.runShim(PUBLISH_SCRIPT, await routing.buildEnv(), routing.repo.repoPath, draft, 'Title', '--confirmed', 'a,b');

        expect(result.code).toEqual(2);
        expect(result.stdout).toEqual('ERROR=malformed label: "a,b"\n');
      });

      it('publish.sh exits 1 with STATUS=failed and keeps the draft when GitHub is unreachable', async () => {
        const draft = await routing.seedDraft('# T\n\nBody.\n');
        const env = await routing.buildEnv({ authTokenAlwaysFails: true });
        const result = await routing.runShim(PUBLISH_SCRIPT, env, routing.repo.repoPath, draft, 'Title', '--confirmed', 'bug');

        expect(result.code).toEqual(1);
        expect(result.stdout).toMatch(/^STATUS=failed\nERROR=.+\n$/);
        expect(await readFile(draft, 'utf8')).toEqual('# T\n\nBody.\n');
      });
    });
  });

  it('rejects missing shim arguments with exit 2 and usage on stderr', async () => {
    const env = await routing.buildEnv();
    const start = await routing.runShim(START_SCRIPT, env);
    const publish = await routing.runShim(PUBLISH_SCRIPT, env, routing.repo.repoPath, 'x.md');

    expect(start.code).toEqual(2);
    expect(start.stderr).toContain('Usage:');
    expect(publish.code).toEqual(2);
    expect(publish.stderr).toContain('Usage:');
  });
});
