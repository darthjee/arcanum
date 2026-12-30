import { writeFile } from 'node:fs/promises';
import path from 'node:path';
import BlockingQuestions from '../../../../lib/commands/shared/BlockingQuestions.js';
import IssueClientFactory from '../../../../lib/utils/github/IssueClientFactory.js';
import GuardedIssueBodyPush from '../../../../lib/services/GuardedIssueBodyPush.js';
import DispatchFailure from '../../../../lib/utils/errors/DispatchFailure.js';
import { captureRejection } from '../../../support/utils/captureRejection.js';
import { createTempDir, removeTempDir } from '../../../support/utils/tempDir.js';

const HUB = 'docs/agents/specs/my-topic/specs.md';
const POINTER = `**Spec hub:** [${HUB}](${HUB})`;
const BODY = `${POINTER}\n\n## Context\n\ntext\n`;
const QUESTIONS = [{ stage: ' discuss ', question: 'Which one?\r\n', pr: 3 }, { stage: 'ci', question: 'Why?' }];
const ENTRIES = [
  { number: 1, stage: 'discuss', pr: 3, question: 'Which one?', answer: '', answered: false },
  { number: 2, stage: 'ci', pr: null, question: 'Why?', answer: '', answered: false }
];

const lines = (entries) => entries.map((entry) => `ENTRY=${JSON.stringify(entry)}\n`).join('');

describe('BlockingQuestions command', () => {
  let body;
  let dir;
  let getIssue;
  let updateIssue;
  let stderr;
  let command;

  const jsonFile = async (content) => {
    const file = path.join(dir, 'input.json');

    await writeFile(file, typeof content === 'string' ? content : JSON.stringify(content));

    return file;
  };
  const write = async (questions = QUESTIONS) => command.write('7', await jsonFile(questions));

  beforeEach(async () => {
    dir = await createTempDir('arcanum-core-blocking-questions-');
    body = BODY;
    getIssue = jasmine.createSpy('getIssue').and.callFake(async () => ({ body }));
    updateIssue = jasmine.createSpy('updateIssue').and.callFake(async (_id, payload) => {
      body = payload.body;
    });
    stderr = jasmine.createSpyObj('stderr', ['write']);

    const origin = { resolve: async () => ({ repo: 'darthjee/arcanum' }) };
    const issueClientFactory = new IssueClientFactory({ origin });

    spyOn(issueClientFactory, 'issueClient').and.returnValue({ getIssue, updateIssue });
    command = new BlockingQuestions({ repoPath: dir }, {
      issueClientFactory,
      guardedPush: new GuardedIssueBodyPush({ origin, issueClientFactory }),
      stderr
    });
  });

  afterEach(async () => {
    await removeTempDir(dir);
  });

  describe('#write', () => {
    it('writes the section, keeping the pointer', async () => {
      expect(await write()).toBe('QUESTIONS=2\nPOINTER=unchanged\n');
      expect(body.startsWith(POINTER)).toBeTrue();
      expect(body).toContain('## Blocking questions');
    });

    it('yields a single section when run twice', async () => {
      await write();
      const once = body;

      await write();

      expect(body).toBe(once);
    });

    [
      ['a failed fetch', () => getIssue.and.rejectWith(new Error('no fetch'))],
      ['a failed PATCH', () => updateIssue.and.rejectWith(new Error('no patch'))],
      ['an unreadable section', () => {
        body = `${BODY}\n## Blocking questions\n\nstray\n`;
      }]
    ].forEach(([name, arrange]) => {
      it(`prints the input questions and the reason on ${name}`, async () => {
        arrange();

        const error = await captureRejection(write());

        expect(error).toBeInstanceOf(DispatchFailure);
        expect(error.exitCode).toBe(1);
        expect(error.stdout).toBe(lines(ENTRIES));
        expect(stderr.write).toHaveBeenCalledWith(jasmine.stringMatching(/^arcanum: .+\n$/));
      });
    });

    [
      'nope', [], {}, [null], [{ question: 'q' }], [{ stage: 'a\nb', question: 'q' }],
      [{ stage: 's', question: ' ' }], [{ stage: 's', question: 'q', pr: 'x' }]
    ].forEach((input) => {
      it(`rejects ${JSON.stringify(input)} before any GitHub call`, async () => {
        const error = await captureRejection(write(input));

        expect(error.message).toContain('invalid');
        expect(getIssue).not.toHaveBeenCalled();
      });
    });

    it('rejects a bad id and a missing file', async () => {
      expect((await captureRejection(command.write('x', 'f'))).message).toContain('Usage:');
      expect((await captureRejection(command.write('7'))).message).toContain('Usage:');
      expect((await captureRejection(command.write('7', '/nope'))).message).toContain('file not found');
    });
  });

  describe('#read', () => {
    it('lists the entries without writing', async () => {
      await write();
      updateIssue.calls.reset();

      expect(await command.read('7')).toBe(`QUESTIONS=2\n${lines(ENTRIES)}`);
      expect(updateIssue).not.toHaveBeenCalled();
    });

    it('rejects extra arguments', async () => {
      expect((await captureRejection(command.read('7', 'x'))).message).toContain('Usage:');
    });
  });

  describe('#resume', () => {
    const answers = async (content) => command.resume('7', '--answers', await jsonFile(content));

    it('is a no-op without a section', async () => {
      expect(await command.resume('7')).toBe('MOVED=0\nUNANSWERED=0\n');
      expect(updateIssue).not.toHaveBeenCalled();
    });

    it('moves the answered questions and reports the others', async () => {
      await write();

      expect(await answers([{ number: 1, answer: 'this' }]))
        .toBe(`MOVED=1\nUNANSWERED=1\n${lines([ENTRIES[1]])}POINTER=unchanged\n`);
      expect(body).toContain('## Autonomous decisions');
      expect(body).not.toContain('## Blocking questions');
      expect(body.startsWith(POINTER)).toBeTrue();
    });

    it('prints every entry when the push fails', async () => {
      await write();
      updateIssue.and.rejectWith(new Error('no patch'));

      const error = await captureRejection(answers([{ number: 1, answer: 'this' }]));

      expect(error.stdout).toBe(lines([{ ...ENTRIES[0], answer: 'this', answered: true }, ENTRIES[1]]));
      expect(stderr.write).toHaveBeenCalledWith('arcanum: no patch\n');
    });

    it('propagates a fetch failure', async () => {
      getIssue.and.rejectWith(new Error('no fetch'));

      expect((await captureRejection(command.resume('7'))).message).toBe('no fetch');
    });

    it('rejects an unknown entry number without pushing', async () => {
      await write();
      updateIssue.calls.reset();

      const error = await captureRejection(answers([{ number: 9, answer: 'x' }]));

      expect(error.message).toContain('unknown entry');
      expect(updateIssue).not.toHaveBeenCalled();
    });

    ['nope', {}, [{ number: 0, answer: 'x' }], [{ number: 1 }]].forEach((input) => {
      it(`rejects the answers ${JSON.stringify(input)} before any GitHub call`, async () => {
        const error = await captureRejection(answers(input));

        expect(error.message).toContain('invalid');
        expect(getIssue).not.toHaveBeenCalled();
      });
    });

    it('rejects bad flags', async () => {
      expect((await captureRejection(command.resume('7', '--answers'))).message).toContain('Usage:');
      expect((await captureRejection(command.resume('7', '--x', 'f'))).message).toContain('Usage:');
    });
  });
});
