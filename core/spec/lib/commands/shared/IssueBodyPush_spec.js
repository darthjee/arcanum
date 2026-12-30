import { writeFile } from 'node:fs/promises';
import path from 'node:path';
import IssueBodyPush from '../../../../lib/commands/shared/IssueBodyPush.js';
import IssueClientFactory from '../../../../lib/utils/github/IssueClientFactory.js';
import { captureRejection } from '../../../support/utils/captureRejection.js';
import { createTempDir, removeTempDir } from '../../../support/utils/tempDir.js';

const HUB = 'docs/agents/specs/my-topic/specs.md';
const POINTER = `**Spec hub:** [${HUB}](${HUB})`;
const OTHER_HUB = 'docs/agents/specs/other-topic/specs.md';
const OTHER_POINTER = `**Spec hub:** [${OTHER_HUB}](${OTHER_HUB})`;
const CURRENT = `# Title\n\n${POINTER}\n\n## Context\n`;
const REPO = 'darthjee/arcanum';

describe('IssueBodyPush', () => {
  let dir;
  let currentIssue;
  let getIssue;
  let updateIssue;
  let command;

  /**
   * Write the new body to the file the command reads.
   * @param {string} content - the body.
   * @returns {Promise<string>} the file path.
   */
  const bodyFile = async (content) => {
    const file = path.join(dir, 'body.md');

    await writeFile(file, content);

    return file;
  };

  /**
   * @returns {object} the payload of the last PATCH.
   */
  const pushed = () => updateIssue.calls.mostRecent().args[1];

  beforeEach(async () => {
    dir = await createTempDir('arcanum-core-issue-body-push-');
    currentIssue = { body: CURRENT, state: 'open' };
    getIssue = jasmine.createSpy('getIssue').and.callFake(async () => currentIssue);
    updateIssue = jasmine.createSpy('updateIssue').and.resolveTo(undefined);

    const issueClientFactory = new IssueClientFactory();

    spyOn(issueClientFactory, 'issueClient').and.returnValue({ getIssue, updateIssue });
    command = new IssueBodyPush(
      { repoPath: '/repo' },
      { issueClientFactory, origin: { resolve: async () => ({ repo: REPO }) } }
    );
  });

  afterEach(async () => {
    await removeTempDir(dir);
  });

  describe('#run', () => {
    // The three regression tests guard.md requires.
    describe('required regression tests', () => {
      it('a rewrite that drops the pointer gets it back', async () => {
        const output = await command.run('7', await bodyFile('# New title\n\n## New context\n'));

        expect(pushed().body).toEqual(`# New title\n\n${POINTER}\n\n## New context`);
        expect(output).toContain('POINTER=reinserted\n');
        expect(output).toContain(`WARNING=the new body dropped the Spec hub pointer; re-inserted at the canonical spot: ${POINTER}\n`);
      });

      it('a changed pointer without the override fails and pushes nothing', async () => {
        const error = await captureRejection(
          command.run('7', await bodyFile(`# Title\n\n${OTHER_POINTER}\n`))
        );

        expect(error.message).toContain('refusing to push');
        expect(updateIssue).not.toHaveBeenCalled();
      });

      it('a body with no pointer is untouched', async () => {
        currentIssue = { body: '## Context\n' };

        const output = await command.run('7', await bodyFile('## New\n\ntext\n'));

        expect(pushed().body).toEqual('## New\n\ntext');
        expect(output).toEqual(`Updated issue #7 on ${REPO}\nPOINTER=absent\n`);
      });
    });

    it('prints the Updated line, the POINTER status, then one WARNING per warning', async () => {
      const output = await command.run('7', await bodyFile(`# Title\n\n## Context\n\n${POINTER}\n`));

      expect(output.split('\n')).toEqual([
        `Updated issue #7 on ${REPO}`,
        'POINTER=unchanged',
        'WARNING=the Spec hub pointer is not at the canonical spot (first line, or right after the title): '
          + POINTER,
        ''
      ]);
    });

    it('reports POINTER=added with a warning when the new body adds a pointer', async () => {
      currentIssue = { body: '## Context' };

      const output = await command.run('7', await bodyFile(`${POINTER}\n\n## Context\n`));

      expect(output).toContain('POINTER=added\nWARNING=');
      expect(pushed().body).toEqual(`${POINTER}\n\n## Context`);
    });

    it('passes a changed pointer as POINTER=changed with --allow-pointer-change', async () => {
      const output = await command.run(
        '7', await bodyFile(`# Title\n\n${OTHER_POINTER}\n`), '--allow-pointer-change'
      );

      expect(output).toEqual(`Updated issue #7 on ${REPO}\nPOINTER=changed\n`);
      expect(pushed().body).toEqual(`# Title\n\n${OTHER_POINTER}`);
    });

    it('still re-inserts a dropped pointer with --allow-pointer-change', async () => {
      const output = await command.run('7', await bodyFile('# Title\n'), '--allow-pointer-change');

      expect(output).toContain('POINTER=reinserted\n');
      expect(pushed().body).toEqual(`# Title\n\n${POINTER}`);
    });

    it('treats a closed issue like an open one', async () => {
      currentIssue = { body: CURRENT, state: 'closed' };

      await command.run('7', await bodyFile('# Title\n'));

      expect(pushed().body).toEqual(`# Title\n\n${POINTER}`);
    });

    it('treats a null current body as pointer-less', async () => {
      currentIssue = { body: null };

      expect(await command.run('7', await bodyFile('text'))).toContain('POINTER=absent');
    });

    describe('title', () => {
      it('does not send a title when --title is omitted', async () => {
        await command.run('7', await bodyFile('# Title'));

        expect(updateIssue).toHaveBeenCalledWith('7', { title: undefined, body: jasmine.any(String) });
        expect(Object.values(pushed()).includes('New')).toBeFalse();
      });

      it('sends the title given with --title', async () => {
        await command.run('7', await bodyFile('# Title'), '--title', 'New title');

        expect(pushed().title).toEqual('New title');
      });

      it('accepts the flags in any order', async () => {
        await command.run(
          '7', await bodyFile(`# T\n\n${OTHER_POINTER}`), '--allow-pointer-change', '--title', 'X'
        );

        expect(pushed().title).toEqual('X');
      });
    });

    describe('failures push nothing', () => {
      it('rejects without any GitHub call when the body file is unreadable', async () => {
        const error = await captureRejection(command.run('7', path.join(dir, 'missing.md')));

        expect(error.message).toEqual(`Error: file not found: ${path.join(dir, 'missing.md')}`);
        expect(getIssue).not.toHaveBeenCalled();
        expect(updateIssue).not.toHaveBeenCalled();
      });

      it('fails closed when the current body cannot be fetched', async () => {
        getIssue.and.rejectWith(new Error('Error: could not fetch issue #7 from darthjee/arcanum'));

        const error = await captureRejection(command.run('7', await bodyFile('# Title')));

        expect(error.message).toContain('could not fetch issue #7');
        expect(updateIssue).not.toHaveBeenCalled();
      });

      it('propagates a failed PATCH', async () => {
        updateIssue.and.rejectWith(new Error('Error: could not update issue #7 on darthjee/arcanum'));

        const error = await captureRejection(command.run('7', await bodyFile('# Title')));

        expect(error.message).toContain('could not update issue #7');
      });

      [
        ['a non-numeric id', ['abc', 'body.md']],
        ['a missing id', []],
        ['a missing file', ['7']],
        ['an unknown flag', ['7', 'body.md', '--force']],
        ['a --title without a value', ['7', 'body.md', '--title']]
      ].forEach(([name, args]) => {
        it(`rejects ${name} with the usage, before any GitHub call`, async () => {
          const error = await captureRejection(command.run(...args));

          expect(error.message).toContain('Usage: issue-body-push');
          expect(getIssue).not.toHaveBeenCalled();
          expect(updateIssue).not.toHaveBeenCalled();
        });
      });
    });
  });
});
